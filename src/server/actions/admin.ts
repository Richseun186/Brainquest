"use server";

import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { levels, questions, users } from "@/server/db/schema";
import { getProfile } from "@/server/data/profile";
import { hashPassword } from "@/server/password";
import { uploadImage } from "@/server/blob";
import { normalizeWord } from "@/server/game";
import { STATUS_APPROVED } from "@/server/generator";
import { RATE_LIMITS, rateLimit } from "@/server/rate-limit";
import { QUESTION_TYPES } from "@/lib/types";
import type { ActionResponse } from "@/server/actions/game";

/* -------------------------------------------------------------------------- */
/*  Admin guard                                                               */
/* -------------------------------------------------------------------------- */

async function requireAdmin() {
  const profile = await getProfile();
  if (!profile) return { ok: false as const, error: "Please sign in." };
  if (profile.role !== "admin") return { ok: false as const, error: "Admins only." };
  const rl = await rateLimit({ ...RATE_LIMITS.adminWrite, id: profile.id });
  if (!rl.success) return { ok: false as const, error: "Too many admin actions — slow down." };
  return { ok: true as const, profile };
}

/* -------------------------------------------------------------------------- */
/*  Questions                                                                 */
/* -------------------------------------------------------------------------- */

const optionSchema = z.object({ id: z.string().min(1).max(8), label: z.string().min(1).max(200), glyph: z.string().max(8).optional() });

const questionSchema = z.object({
  id: z.string().uuid().optional(),
  levelSlug: z.enum(["jss1", "jss2", "jss3", "ss1", "ss2", "ss3"]),
  type: z.enum(QUESTION_TYPES),
  difficulty: z.coerce.number().int().min(1).max(5),
  prompt: z.string().min(5).max(1000),
  hint: z.string().max(400).optional(),
  imageUrl: z.string().url().nullable().optional(),
  /** Up to four clue pictures for a "4 Pics 1 Word" question. */
  imageUrls: z.array(z.string().url()).max(4).optional(),
  options: z.array(optionSchema).max(6),
  answer: z.string().min(1).max(64),
  explanation: z.string().min(3).max(1000),
  active: z.coerce.boolean().optional(),
});

export async function saveQuestion(rawInput: z.input<typeof questionSchema>): Promise<ActionResponse<{ id: string }>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = questionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid question." };
  }
  const data = parsed.data;

  // "4 Pics 1 Word" answers are words; everything else is multiple choice.
  let answer = data.answer;
  if (data.type === "four_pics") {
    answer = normalizeWord(data.answer);
    if (answer.length < 3) {
      return { ok: false, error: "Enter a word answer of at least 3 letters." };
    }
    if (!data.imageUrls || data.imageUrls.length === 0) {
      return { ok: false, error: "Add at least one clue picture (ideally four)." };
    }
  } else {
    if (data.options.length < 2) return { ok: false, error: "Add at least two options." };
    if (!data.options.some((o) => o.id === answer)) {
      return { ok: false, error: "The correct answer must match one of the options." };
    }
  }

  const [level] = await db.select().from(levels).where(eq(levels.slug, data.levelSlug)).limit(1);
  if (!level) return { ok: false, error: `Unknown level "${data.levelSlug}".` };

  const values = {
    levelId: level.id,
    type: data.type,
    difficulty: data.difficulty,
    prompt: data.prompt,
    hint: data.hint ?? null,
    imageUrl: data.imageUrl ?? null,
    imageUrls: data.imageUrls ?? [],
    options: data.type === "four_pics" ? [] : data.options,
    answer,
    explanation: data.explanation,
    active: data.active ?? true,
  };

  if (data.id) {
    const [row] = await db.update(questions).set(values).where(eq(questions.id, data.id)).returning();
    revalidatePath("/admin");
    revalidatePath(`/play/${data.levelSlug}`);
    return { ok: true, data: { id: row.id } };
  }

  const [row] = await db.insert(questions).values(values).returning();
  revalidatePath("/admin");
  revalidatePath(`/play/${data.levelSlug}`);
  return { ok: true, data: { id: row.id } };
}

export async function deleteQuestion(id: string): Promise<ActionResponse<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid id." };
  await db.delete(questions).where(eq(questions.id, id));
  revalidatePath("/admin");
  return { ok: true, data: null };
}

export async function toggleQuestionActive(id: string, active: boolean): Promise<ActionResponse<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;
  await db.update(questions).set({ active }).where(eq(questions.id, id));
  revalidatePath("/admin");
  return { ok: true, data: null };
}

/**
 * Approve a generated question so it can be dealt to students. Used by the
 * review queue when `GENERATE_REVIEW_AI=1` puts AI questions in "pending".
 */
export async function approveQuestion(id: string): Promise<ActionResponse<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid id." };
  await db
    .update(questions)
    .set({ status: STATUS_APPROVED, active: true })
    .where(eq(questions.id, id));
  revalidatePath("/admin");
  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  Image upload                                                              */
/* -------------------------------------------------------------------------- */

export async function uploadQuestionImage(formData: FormData): Promise<ActionResponse<{ url: string }>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Choose an image file first." };
  }
  try {
    const uploaded = await uploadImage(file, "questions");
    return { ok: true, data: { url: uploaded.url } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Upload failed." };
  }
}

/** Used by the admin table. */
export async function listQuestionsAdmin(levelSlug?: string) {
  const guard = await requireAdmin();
  if (!guard.ok) return [];
  if (levelSlug) {
    const [level] = await db.select().from(levels).where(eq(levels.slug, levelSlug)).limit(1);
    if (!level) return [];
    return db
      .select()
      .from(questions)
      .where(eq(questions.levelId, level.id))
      .orderBy(desc(questions.createdAt))
      .limit(100);
  }
  return db.select().from(questions).orderBy(desc(questions.createdAt)).limit(100);
}

/* -------------------------------------------------------------------------- */
/*  Password resets                                                           */
/* -------------------------------------------------------------------------- */

const resetPasswordSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .max(20, "Username must be no more than 20 characters.")
    .regex(/^[A-Za-z0-9_]+$/, "Usernames use letters, numbers, and underscores only.")
    .transform((value) => value.toLowerCase()),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be no more than 128 characters."),
});

/**
 * Admin-only: set a new password for a student who forgot theirs. Username/password
 * accounts have no email on file, so this is the recovery path.
 */
export async function adminResetUserPassword(
  rawInput: z.input<typeof resetPasswordSchema>,
): Promise<ActionResponse<{ username: string }>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = resetPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the details." };
  }

  const [target] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, parsed.data.username))
    .limit(1);
  if (!target) return { ok: false, error: `No account found for "${parsed.data.username}".` };

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.newPassword), updatedAt: new Date() })
    .where(eq(users.id, target.id));

  revalidatePath("/admin/users");
  return { ok: true, data: { username: parsed.data.username } };
}

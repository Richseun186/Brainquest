"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { unstable_update } from "@/auth";
import { db } from "@/server/db";
import { classes, schools, users } from "@/server/db/schema";
import { getProfile, updateProfile } from "@/server/data/profile";
import { DEFAULT_TIMEZONE, isValidTimeZone } from "@/lib/day";
import type { ActionResponse } from "@/server/actions/game";
import { checkAuthRateLimit } from "@/server/auth-limits";
import { hashPassword, verifyPassword } from "@/server/password";

const onboardingSchema = z.object({
  nickname: z
    .string()
    .trim()
    .min(3, "Pick a nickname with at least 3 letters.")
    .max(20, "Keep your nickname under 20 letters.")
    .regex(/^[A-Za-z0-9 _-]+$/, "Use letters, numbers, spaces, - or _ only."),
  avatarEmoji: z.string().min(1).max(8).optional(),
  timezone: z.string().max(64).optional(),
  schoolName: z.string().trim().max(160).optional(),
  className: z.string().trim().max(80).optional(),
  username: z.string().optional(),
  password: z.string().optional(),
});

/**
 * Save the student's nickname (their public identity — real names stay private),
 * optional school/class, and detected timezone.
 */
export async function completeOnboarding(
  rawInput: z.input<typeof onboardingSchema>,
): Promise<ActionResponse<{ nickname: string }>> {
  const parsed = onboardingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your details." };
  }
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "Please sign in first." };

  let credentialsPatch: { username?: string; passwordHash?: string } = {};
  if (!profile.username) {
    const credentials = z
      .object({
        username: z
          .string()
          .trim()
          .min(3, "Username must be at least 3 characters.")
          .max(20, "Username must be no more than 20 characters.")
          .regex(/^[A-Za-z0-9_]+$/, "Use letters, numbers, and underscores only.")
          .transform((value) => value.toLowerCase()),
        password: z
          .string()
          .min(8, "Password must be at least 8 characters.")
          .max(128, "Password must be no more than 128 characters."),
      })
      .safeParse({ username: parsed.data.username, password: parsed.data.password });
    if (!credentials.success) {
      return {
        ok: false,
        error: credentials.error.issues[0]?.message ?? "Please choose a username and password.",
      };
    }
    const allowed = await checkAuthRateLimit("account-claim", profile.id, 5, 60 * 60);
    if (!allowed) return { ok: false, error: "Too many attempts. Please try again later." };
    credentialsPatch = {
      username: credentials.data.username,
      passwordHash: await hashPassword(credentials.data.password),
    };
  } else if (parsed.data.username !== undefined || parsed.data.password !== undefined) {
    return { ok: false, error: "This account already has username sign-in enabled." };
  }

  let schoolId: string | null = profile.schoolId;
  let classId: string | null = profile.classId;

  const schoolName = parsed.data.schoolName?.trim();
  if (schoolName) {
    const inserted = await db
      .insert(schools)
      .values({ name: schoolName })
      .onConflictDoNothing({ target: schools.name })
      .returning();
    const school =
      inserted[0] ??
      (await db.select().from(schools).where(eq(schools.name, schoolName)).limit(1))[0];
    schoolId = school?.id ?? null;

    const className = parsed.data.className?.trim();
    if (schoolId && className) {
      const insertedClass = await db
        .insert(classes)
        .values({ schoolId, name: className, levelSlug: null })
        .onConflictDoNothing({ target: [classes.schoolId, classes.name] })
        .returning();
      const klass =
        insertedClass[0] ??
        (
          await db
            .select()
            .from(classes)
            .where(eq(classes.name, className))
            .limit(1)
        )[0];
      classId = klass?.id ?? null;
    }
  }

  const timezone = isValidTimeZone(parsed.data.timezone) ? parsed.data.timezone! : DEFAULT_TIMEZONE;

  try {
    await db
      .update(users)
      .set({
        ...credentialsPatch,
        nickname: parsed.data.nickname,
        avatarEmoji: parsed.data.avatarEmoji ?? profile.avatarEmoji ?? "🦉",
        timezone,
        schoolId,
        classId,
        updatedAt: new Date(),
      })
      .where(eq(users.id, profile.id));
  } catch (error) {
    if ((error as { code?: string })?.code === "23505") {
      return { ok: false, error: "That username is already taken. Please choose another." };
    }
    throw error;
  }

  // Refresh the JWT so the new nickname/avatar appear immediately.
  await unstable_update({
    nickname: parsed.data.nickname,
    avatarEmoji: parsed.data.avatarEmoji ?? profile.avatarEmoji ?? "🦉",
    timezone,
  } as never);

  revalidatePath("/map");
  revalidatePath("/");
  return { ok: true, data: { nickname: parsed.data.nickname } };
}

const timezoneSchema = z.object({ timezone: z.string().max(64) });

/**
 * Sync the browser's IANA timezone on first load so the day key matches the
 * student's real local midnight even before they finish onboarding.
 */
export async function syncTimezone(rawInput: z.input<typeof timezoneSchema>): Promise<ActionResponse<null>> {
  const parsed = timezoneSchema.safeParse(rawInput);
  if (!parsed.success || !isValidTimeZone(parsed.data.timezone)) {
    return { ok: false, error: "Unknown timezone." };
  }
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "Please sign in first." };
  if (profile.timezone === parsed.data.timezone) return { ok: true, data: null };

  await updateProfile(profile.id, { timezone: parsed.data.timezone });
  revalidatePath("/map");
  return { ok: true, data: null };
}

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password.").max(128),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be no more than 128 characters."),
});

/**
 * Self-service: let a signed-in student change their own password after
 * confirming the current one. No email needed.
 */
export async function changePassword(
  rawInput: z.input<typeof passwordChangeSchema>,
): Promise<ActionResponse<null>> {
  const parsed = passwordChangeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your details." };
  }
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "Please sign in first." };
  if (!profile.username) return { ok: false, error: "This account doesn't have a password yet." };

  const allowed = await checkAuthRateLimit("password-change", profile.id, 5, 60 * 60);
  if (!allowed) return { ok: false, error: "Too many attempts. Please try again later." };

  const [row] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, profile.id))
    .limit(1);
  if (!row?.passwordHash) return { ok: false, error: "This account doesn't have a password yet." };

  const matches = await verifyPassword(parsed.data.currentPassword, row.passwordHash);
  if (!matches) return { ok: false, error: "Your current password is incorrect." };

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.newPassword), updatedAt: new Date() })
    .where(eq(users.id, profile.id));

  return { ok: true, data: null };
}

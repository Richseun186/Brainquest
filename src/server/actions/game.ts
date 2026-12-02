"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { attempts, dailyProgress, levels, questions, sessions, users } from "@/server/db/schema";
import { getProfile, timezoneOf } from "@/server/data/profile";
import { currentDayKey, dayKeyFor } from "@/lib/day";
import { MAX_LEVEL_ORDER } from "@/lib/levels";
import {
  XP_PER_CORRECT,
  XP_PER_DIFFICULTY,
  getCurrentQuestion,
  getNextLevel,
  getSessionById,
  normalizeWord,
  toPublicQuestion,
} from "@/server/game";
import { consumeHelp, getHelpsRemaining } from "@/server/helps";
import { addXpToLeaderboards } from "@/server/leaderboard";
import { RATE_LIMITS, rateLimit } from "@/server/rate-limit";
import {
  HELP_TYPES,
  type AnswerResult,
  type HelpResult,
  type HelpType,
  type LevelSlug,
  type PublicQuestion,
} from "@/lib/types";

export type ActionResponse<T> = { ok: true; data: T } | { ok: false; error: string };

const submitSchema = z.object({
  sessionId: z.string().uuid(),
  questionId: z.string().uuid(),
  selectedOptionId: z.string().min(1).max(64),
  timeMs: z.number().int().min(0).max(30 * 60 * 1000).default(0),
  usedHelp: z.enum(["hint", "fifty_fifty"]).nullable().optional(),
});

const helpSchema = z.object({
  sessionId: z.string().uuid(),
  questionId: z.string().uuid(),
  help: z.enum(HELP_TYPES),
});

/* -------------------------------------------------------------------------- */
/*  Shared guards                                                             */
/* -------------------------------------------------------------------------- */

type GuardOk = {
  ok: true;
  userId: string;
  timezone: string;
  dayKey: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  profile: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  session: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  question: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  level: any;
};
type GuardErr = { ok: false; error: string };

async function guardAction(sessionId: string, questionId: string, bucket: keyof typeof RATE_LIMITS) {
  const profile = await getProfile();
  if (!profile) return { ok: false as const, error: "Please sign in to play." } satisfies GuardErr;

  const timezone = timezoneOf(profile);
  const dayKey = currentDayKey(timezone);

  const rl = await rateLimit({ ...RATE_LIMITS[bucket], id: profile.id });
  if (!rl.success) {
    return {
      ok: false as const,
      error: "Whoa, slow down a little. Try again in a few seconds.",
    } satisfies GuardErr;
  }

  const session = await getSessionById(sessionId);
  if (!session || session.userId !== profile.id) {
    return { ok: false as const, error: "We couldn't find that game session." } satisfies GuardErr;
  }
  if (session.dayKey !== dayKey) {
    return {
      ok: false as const,
      error: "That session belongs to yesterday. Start a fresh one for today!",
    } satisfies GuardErr;
  }
  if (session.status !== "active") {
    return { ok: false as const, error: "This session is already finished." } satisfies GuardErr;
  }
  // Only the exact next question may be answered — blocks replay and ordering hacks.
  const expectedId = session.questionIds[session.totalAnswered];
  if (!expectedId || expectedId !== questionId) {
    return { ok: false as const, error: "That question is out of order." } satisfies GuardErr;
  }

  const [question] = await db.select().from(questions).where(eq(questions.id, expectedId)).limit(1);
  if (!question) return { ok: false as const, error: "Question not found." } satisfies GuardErr;

  const [level] = await db.select().from(levels).where(eq(levels.id, session.levelId)).limit(1);
  if (!level) return { ok: false as const, error: "Level not found." } satisfies GuardErr;

  return {
    ok: true as const,
    userId: profile.id,
    timezone,
    dayKey,
    profile,
    session,
    question,
    level,
  } satisfies GuardOk;
}

/* -------------------------------------------------------------------------- */
/*  Submit an answer                                                          */
/* -------------------------------------------------------------------------- */

export async function submitAnswer(
  rawInput: z.input<typeof submitSchema>,
): Promise<ActionResponse<AnswerResult>> {
  const parsed = submitSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "That answer looked malformed." };

  const guard = await guardAction(parsed.data.sessionId, parsed.data.questionId, "submitAnswer");
  if (!guard.ok) return guard;
  const { userId, timezone, dayKey, session, question, level, profile } = guard;

  // Server-side validation — the correct answer never leaves the server until now.
  // "4 Pics 1 Word" answers are words; everything else compares option ids.
  const correct =
    question.type === "four_pics"
      ? normalizeWord(parsed.data.selectedOptionId) === normalizeWord(question.answer)
      : parsed.data.selectedOptionId === question.answer;
  const xpAwarded = correct ? XP_PER_CORRECT + question.difficulty * XP_PER_DIFFICULTY : 0;

  try {
    await db.insert(attempts).values({
      sessionId: session.id,
      userId,
      questionId: question.id,
      dayKey,
      selectedOption: parsed.data.selectedOptionId,
      isCorrect: correct,
      usedHelp: parsed.data.usedHelp ?? null,
      timeMs: parsed.data.timeMs,
    });
  } catch {
    // Unique (session_id, question_id) — a double tap already recorded it.
    return { ok: false, error: "We already recorded that answer." };
  }

  const correctCount = session.correctCount + (correct ? 1 : 0);
  const totalAnswered = session.totalAnswered + 1;
  const checkpointMet = correctCount >= level.checkpointTarget;
  const exhausted = totalAnswered >= session.questionIds.length;
  const sessionComplete = checkpointMet || exhausted;

  await db
    .update(sessions)
    .set({
      correctCount,
      totalAnswered,
      passed: checkpointMet,
      status: sessionComplete ? (checkpointMet ? "passed" : "failed") : "active",
      endedAt: sessionComplete ? new Date() : null,
    })
    .where(eq(sessions.id, session.id));

  await db
    .update(dailyProgress)
    .set({
      questionsAttempted: sql`${dailyProgress.questionsAttempted} + 1`,
      correctCount: sql`${dailyProgress.correctCount} + ${correct ? 1 : 0}`,
      xpEarned: sql`${dailyProgress.xpEarned} + ${xpAwarded}`,
      checkpointMet: checkpointMet ? true : sql`${dailyProgress.checkpointMet}`,
      levelId: session.levelId,
      updatedAt: new Date(),
    })
    .where(and(eq(dailyProgress.userId, userId), eq(dailyProgress.dayKey, dayKey)));

  /* Unlock + reward ------------------------------------------------------- */
  let unlocked: AnswerResult["unlocked"];
  let levelRewardXp = 0;
  if (checkpointMet && level.order < MAX_LEVEL_ORDER && profile.currentLevelOrder <= level.order) {
    const next = await getNextLevel(level.order);
    if (next) {
      unlocked = { slug: next.slug as LevelSlug, title: next.title, badgeEmoji: next.badgeEmoji };
      levelRewardXp = level.rewardXp;
    }
  }

  /* Streak + XP ----------------------------------------------------------- */
  const yesterday = dayKeyFor(new Date(Date.now() - 24 * 60 * 60 * 1000), timezone);
  const totalXpGain = xpAwarded + levelRewardXp;
  const userPatch: Record<string, unknown> = {
    xp: sql`${users.xp} + ${totalXpGain}`,
    updatedAt: new Date(),
  };

  if (checkpointMet && profile.lastActiveDayKey !== dayKey) {
    const nextStreak = profile.lastActiveDayKey === yesterday ? profile.streak + 1 : 1;
    userPatch.streak = nextStreak;
    userPatch.longestStreak = Math.max(profile.longestStreak, nextStreak);
    userPatch.lastActiveDayKey = dayKey;
  }
  if (unlocked) {
    userPatch.currentLevelOrder = sql`GREATEST(${users.currentLevelOrder}, ${level.order + 1})`;
  }

  await db.update(users).set(userPatch).where(eq(users.id, userId));

  if (totalXpGain > 0) {
    void addXpToLeaderboards({
      userId,
      schoolId: profile.schoolId,
      classId: profile.classId,
      dayKey,
      timezone,
      xp: totalXpGain,
    }).catch(() => undefined);
  }

  /* Next question --------------------------------------------------------- */
  let nextQuestion = null as AnswerResult["nextQuestion"];
  if (!sessionComplete) {
    const nextIndex = totalAnswered;
    const nextId = session.questionIds[nextIndex];
    if (nextId) {
      const [row] = await db.select().from(questions).where(eq(questions.id, nextId)).limit(1);
      if (row) nextQuestion = toPublicQuestion(row, nextIndex, session.questionIds.length);
    }
  }

  revalidatePath("/map");
  revalidatePath(`/play/${level.slug}`);

  return {
    ok: true,
    data: {
      correct,
      correctOptionId: question.answer,
      explanation: question.explanation,
      correctCount,
      totalAnswered,
      xpAwarded: xpAwarded + levelRewardXp,
      checkpointMet,
      sessionComplete,
      unlocked,
      nextQuestion,
    },
  };
}

/* -------------------------------------------------------------------------- */
/*  Spend a help                                                              */
/* -------------------------------------------------------------------------- */

export async function useHelp(rawInput: z.input<typeof helpSchema>): Promise<ActionResponse<HelpResult>> {
  const parsed = helpSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "That help request looked malformed." };

  const guard = await guardAction(parsed.data.sessionId, parsed.data.questionId, "useHelp");
  if (!guard.ok) return guard;
  const { userId, timezone, dayKey, session, question } = guard;

  const help: HelpType = parsed.data.help;

  // Hint and 50/50 are free to *reveal* only after the help is banked.
  if (help === "hint") {
    const spend = await consumeHelp(userId, dayKey, timezone, help);
    if (!spend.ok) return { ok: false, error: "You have used all 3 helps for today. Fresh ones tomorrow!" };
    const helpsRemaining = await getHelpsRemaining(userId, dayKey, timezone);
    const hint =
      question.hint ??
      `Look at the clues in "${question.prompt.slice(0, 60)}..." and think about what fits best.`;
    return { ok: true, data: { kind: "hint", hint, helpsRemaining } };
  }

  if (help === "fifty_fifty") {
    // 50/50 only makes sense for multiple-choice questions.
    if (question.type === "four_pics") {
      return { ok: false, error: "50/50 isn't available for 4 Pics 1 Word — try a 💡 Hint instead!" };
    }
    const spend = await consumeHelp(userId, dayKey, timezone, help);
    if (!spend.ok) return { ok: false, error: "You have used all 3 helps for today. Fresh ones tomorrow!" };
    const helpsRemaining = await getHelpsRemaining(userId, dayKey, timezone);

    // Keep the correct option plus exactly one wrong one.
    const wrong = question.options.filter((o) => o.id !== question.answer);
    const keepWrong = wrong[Math.floor(Math.random() * wrong.length)];
    const optionIds = [question.answer, keepWrong?.id].filter(Boolean) as string[];
    return { ok: true, data: { kind: "fifty_fifty", optionIds, helpsRemaining } };
  }

  // Skip — advance the paper without counting a correct answer.
  const spend = await consumeHelp(userId, dayKey, timezone, help);
  if (!spend.ok) return { ok: false, error: "You have used all 3 helps for today. Fresh ones tomorrow!" };
  const helpsRemaining = await getHelpsRemaining(userId, dayKey, timezone);

  await db.insert(attempts).values({
    sessionId: session.id,
    userId,
    questionId: question.id,
    dayKey,
    selectedOption: null,
    isCorrect: false,
    usedHelp: "skip",
    timeMs: 0,
  });

  const totalAnswered = session.totalAnswered + 1;
  const exhausted = totalAnswered >= session.questionIds.length;
  const checkpointMet = session.correctCount >= guard.level.checkpointTarget;

  await db
    .update(sessions)
    .set({
      totalAnswered,
      status: exhausted && !checkpointMet ? "failed" : "active",
      endedAt: exhausted && !checkpointMet ? new Date() : null,
    })
    .where(eq(sessions.id, session.id));

  await db
    .update(dailyProgress)
    .set({
      questionsAttempted: sql`${dailyProgress.questionsAttempted} + 1`,
      updatedAt: new Date(),
    })
    .where(and(eq(dailyProgress.userId, userId), eq(dailyProgress.dayKey, dayKey)));

  let nextQuestion: PublicQuestion | null = null;
  if (!exhausted) {
    const nextId = session.questionIds[totalAnswered];
    if (nextId) {
      const [row] = await db.select().from(questions).where(eq(questions.id, nextId)).limit(1);
      if (row) nextQuestion = toPublicQuestion(row, totalAnswered, session.questionIds.length);
    }
  }

  revalidatePath(`/play/${guard.level.slug}`);
  return { ok: true, data: { kind: "skip", nextQuestion, helpsRemaining } };
}

/** Exposed so the play screen can refresh the glowing help icons on mount. */
export async function fetchHelpsRemaining() {
  const profile = await getProfile();
  if (!profile) return null;
  const timezone = timezoneOf(profile);
  return getHelpsRemaining(profile.id, currentDayKey(timezone), timezone);
}

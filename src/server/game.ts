import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import {
  dailyProgress,
  levels,
  questions,
  sessions,
  type Level,
  type Question,
  type Session,
} from "@/server/db/schema";
import type { LevelSummary, PublicQuestion } from "@/lib/types";
import { MAX_LEVEL_ORDER } from "@/lib/levels";
import { contentDayKey } from "@/lib/day";
import { GENERATED_SOURCE, STATUS_APPROVED } from "@/server/generator";
import { seededShuffle } from "@/lib/utils";

export const MAX_HELPS_PER_DAY = 3;
export const XP_PER_CORRECT = 10;
export const XP_PER_DIFFICULTY = 2;

/* -------------------------------------------------------------------------- */
/*  Deterministic seeding                                                     */
/* -------------------------------------------------------------------------- */

/** FNV-1a — turns a string seed into a 32-bit integer for seededShuffle. */
export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* -------------------------------------------------------------------------- */
/*  Levels                                                                    */
/* -------------------------------------------------------------------------- */

export async function getAllLevels(): Promise<Level[]> {
  return db.select().from(levels).orderBy(asc(levels.order));
}

export async function getLevelById(id: string): Promise<Level | null> {
  const [row] = await db.select().from(levels).where(eq(levels.id, id)).limit(1);
  return row ?? null;
}

export async function getLevelBySlug(slug: string): Promise<Level | null> {
  const [row] = await db.select().from(levels).where(eq(levels.slug, slug)).limit(1);
  return row ?? null;
}

/** Every session the student has for a given local day (usually 0–1 per level). */
export async function getSessionsForDay(userId: string, dayKey: string): Promise<Session[]> {
  return db
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), eq(sessions.dayKey, dayKey)));
}

/**
 * The level map state. `currentLevelOrder` is the highest level the student has
 * unlocked; everything above it is locked.
 */
export async function getLevelMap(currentLevelOrder: number): Promise<LevelSummary[]> {
  const all = await getAllLevels();
  return all.map((level) => ({
    id: level.id,
    slug: level.slug as LevelSummary["slug"],
    order: level.order,
    title: level.title,
    badgeEmoji: level.badgeEmoji,
    description: level.description,
    checkpointTarget: level.checkpointTarget,
    checkpointTotal: level.checkpointTotal,
    state: level.order < currentLevelOrder ? "unlocked" : level.order === currentLevelOrder ? "current" : "locked",
    bestCorrect: 0,
    passedToday: false,
  }));
}

/** The next level after `order`, or null when already at the top. */
export async function getNextLevel(order: number): Promise<Level | null> {
  if (order >= MAX_LEVEL_ORDER) return null;
  const [row] = await db.select().from(levels).where(eq(levels.order, order + 1)).limit(1);
  return row ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Question dealing                                                          */
/* -------------------------------------------------------------------------- */

/** Shuffle a pool within each difficulty band, then return it easiest → hardest. */
function shuffleByDifficulty(pool: Question[], seedNum: number): Question[] {
  const bands = new Map<number, Question[]>();
  for (const q of pool) {
    const band = bands.get(q.difficulty) ?? [];
    band.push(q);
    bands.set(q.difficulty, band);
  }

  const ordered: Question[] = [];
  for (const difficulty of [...bands.keys()].sort((a, b) => a - b)) {
    ordered.push(...seededShuffle(bands.get(difficulty)!, seedNum + difficulty));
  }
  return ordered;
}

/**
 * Deal `count` questions for a level.
 *
 * Preference order:
 *  1. **Today's fresh set** — questions the daily generator created for the current
 *     content day (UTC) and that have been approved. This is what makes the paper
 *     feel new every day.
 *  2. **Evergreen bank** — the curated seed questions (and any admin-added ones),
 *     which have no `dayKey`. Used to top up when today's fresh set is short, so a
 *     level is never under-filled if the generator hasn't run yet.
 *
 * Within each source the questions are shuffled per difficulty band so two students
 * (or two days) never get an identical paper. Pending/unapproved questions are
 * never dealt.
 */
export async function dealQuestions(levelId: string, count: number, seed: string): Promise<Question[]> {
  const seedNum = hashSeed(seed);
  const dayKey = contentDayKey();

  const fresh = await db
    .select()
    .from(questions)
    .where(
      and(
        eq(questions.levelId, levelId),
        eq(questions.active, true),
        eq(questions.source, GENERATED_SOURCE),
        eq(questions.status, STATUS_APPROVED),
        eq(questions.dayKey, dayKey),
      ),
    )
    .orderBy(asc(questions.difficulty), asc(questions.createdAt));

  const prioritised = shuffleByDifficulty(fresh, seedNum);
  if (prioritised.length >= count) return prioritised.slice(0, count);

  // Top up from the evergreen bank (no day key) — never dealing pending questions.
  const evergreen = await db
    .select()
    .from(questions)
    .where(
      and(
        eq(questions.levelId, levelId),
        eq(questions.active, true),
        eq(questions.status, STATUS_APPROVED),
        isNull(questions.dayKey),
      ),
    )
    .orderBy(asc(questions.difficulty), asc(questions.createdAt));

  const topUp = shuffleByDifficulty(evergreen, seedNum + 1).slice(0, count - prioritised.length);
  const combined = [...prioritised, ...topUp];
  // A stable sort keeps the per-band shuffle while giving a clean difficulty ramp.
  combined.sort((a, b) => a.difficulty - b.difficulty);
  return combined;
}

/** Uppercase A–Z only — how a "4 Pics 1 Word" answer is compared and displayed. */
export function normalizeWord(input: string): string {
  return input.toUpperCase().replace(/[^A-Z]/g, "");
}

/** A small pool of common letters used as decoys in a "4 Pics 1 Word" letter bank. */
const LETTER_DECOYS = "AEIOURSTLNBCDGMPH";

/**
 * Build a shuffled letter bank for a "4 Pics 1 Word" question: the answer's
 * letters plus a few decoys, so the student has to think rather than just tap
 * the obvious letters. Deterministic per question so it never shifts mid-play.
 */
export function buildLetterBank(answer: string, seed: number, decoyCount = 3): string[] {
  const letters = normalizeWord(answer).split("");
  const decoys = seededShuffle(LETTER_DECOYS.split(""), seed + 7).slice(0, decoyCount);
  return seededShuffle([...letters, ...decoys], seed);
}

/** Convert a DB question into the safe, client-facing shape. */
export function toPublicQuestion(
  question: Question,
  order: number,
  total: number,
  optionIds?: string[],
): PublicQuestion {
  const isFourPics = question.type === "four_pics";
  const options = isFourPics
    ? []
    : optionIds
      ? question.options.filter((o) => optionIds.includes(o.id))
      : question.options;

  return {
    id: question.id,
    type: question.type,
    difficulty: question.difficulty,
    prompt: question.prompt,
    imageUrl: question.imageUrl,
    options,
    imageUrls: question.imageUrls ?? [],
    imagePrompt: question.imagePrompt ?? null,
    ...(isFourPics
      ? {
          letters: buildLetterBank(question.answer, hashSeed(question.id)),
          wordLength: normalizeWord(question.answer).length,
        }
      : {}),
    order,
    total,
  };
}

/* -------------------------------------------------------------------------- */
/*  Sessions                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Return today's session for a level, creating one if needed. A session is
 * "one paper per level per day" — once it is finished (passed or failed) it is
 * returned as-is so the student cannot farm XP by replaying.
 */
export async function getOrCreateSession(userId: string, level: Level, dayKey: string): Promise<Session> {
  const [existing] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        eq(sessions.levelId, level.id),
        eq(sessions.dayKey, dayKey),
      ),
    )
    .limit(1);

  if (existing) return existing;

  const dealt = await dealQuestions(level.id, level.checkpointTotal, `${userId}:${level.id}:${dayKey}`);
  const inserted = await db
    .insert(sessions)
    .values({
      userId,
      levelId: level.id,
      dayKey,
      questionIds: dealt.map((q) => q.id),
    })
    .onConflictDoNothing({ target: [sessions.userId, sessions.levelId, sessions.dayKey] })
    .returning();

  if (inserted[0]) {
    await ensureDailyProgress(userId, dayKey, level.id);
    return inserted[0];
  }

  // Lost the race with a concurrent request — read the winner.
  const [row] = await db
    .select()
    .from(sessions)
    .where(
      and(eq(sessions.userId, userId), eq(sessions.levelId, level.id), eq(sessions.dayKey, dayKey)),
    )
    .limit(1);
  return row;
}

export async function getSessionById(sessionId: string): Promise<Session | null> {
  const [row] = await db.select().from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  return row ?? null;
}

/** Load the question the student should be looking at right now. */
export async function getCurrentQuestion(session: Session): Promise<PublicQuestion | null> {
  if (session.status !== "active") return null;
  const index = session.totalAnswered;
  const questionId = session.questionIds[index];
  if (!questionId) return null;

  const [question] = await db.select().from(questions).where(eq(questions.id, questionId)).limit(1);
  if (!question) return null;
  return toPublicQuestion(question, index, session.questionIds.length);
}

/* -------------------------------------------------------------------------- */
/*  Daily progress                                                            */
/* -------------------------------------------------------------------------- */

export async function ensureDailyProgress(userId: string, dayKey: string, levelId: string | null) {
  await db
    .insert(dailyProgress)
    .values({ userId, dayKey, levelId })
    .onConflictDoNothing({ target: [dailyProgress.userId, dailyProgress.dayKey] });
}

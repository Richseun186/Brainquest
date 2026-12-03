/**
 * The daily content job.
 *
 * Once a day it makes sure every level has a fresh set of questions for the
 * current content day (the UTC date). It fills the paper from the free template
 * generator first, then — if an AI provider is configured — tops it up with
 * freshly illustrated picture questions.
 *
 * It is **idempotent and resumable**: it only ever creates what is missing, upserts
 * on the question `slug`, and bails out when its time budget is exhausted. That
 * makes it safe to run on a schedule (or to re-trigger by hand) without piling up
 * duplicates or blowing a serverless timeout.
 */
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import { levels, questions } from "@/server/db/schema";
import { contentDayKey } from "@/lib/day";
import { aiConfigured, generateAiQuestions, type AiDraft } from "./ai";
import { clamp, hashString, mulberry32, randInt, type Rng } from "./random";
import { logicNumber, patternSequence, wordScramble, type DraftQuestion } from "./templates";
import {
  antonym,
  figureOfSpeech,
  mathsFun,
  quantitativeReasoning,
  sentenceFill,
  synonym,
} from "./subjects";

export const GENERATED_SOURCE = "generated";
export const SEED_SOURCE = "seed";
export const STATUS_APPROVED = "approved";
export const STATUS_PENDING = "pending";

/** The picture-based types only the AI generator produces. */
const AI_TYPES = ["picture_riddle", "four_pics"] as const;

export type LevelGeneration = {
  slug: string;
  templates: number;
  ai: number;
};

export type GenerationReport = {
  dayKey: string;
  aiEnabled: boolean;
  aiStatus: string;
  levels: LevelGeneration[];
  durationMs: number;
};

function baseDifficulty(order: number): number {
  return clamp(Math.ceil((order * 5) / 6), 1, 5);
}

/**
 * The free, always-available generators, in a fixed mix order. Cycling through
 * them spreads each day's fresh paper across logic, maths, quantitative
 * reasoning and English subjects.
 */
const GENERATORS: Array<(rng: Rng, difficulty: number) => DraftQuestion> = [
  logicNumber,
  mathsFun,
  patternSequence,
  quantitativeReasoning,
  wordScramble,
  synonym,
  antonym,
  figureOfSpeech,
  sentenceFill,
];

/** A deterministic batch of template questions for one level and day. */
function buildTemplateBatch(levelSlug: string, order: number, count: number, dayKey: string): DraftQuestion[] {
  const rng: Rng = mulberry32(hashString(`${dayKey}:${levelSlug}`));
  const base = baseDifficulty(order);
  const offset = randInt(rng, 0, GENERATORS.length - 1);

  const out: DraftQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const generator = GENERATORS[(offset + i) % GENERATORS.length];
    const difficulty = clamp(base + randInt(rng, -1, 0), 1, 5);
    out.push(generator(rng, difficulty));
  }
  return out;
}

type InsertRow = typeof questions.$inferInsert;

function draftToRow(
  draft: DraftQuestion | AiDraft,
  opts: { levelId: string; dayKey: string; levelSlug: string; index: number; status: string },
): InsertRow {
  const withImages = draft as Partial<AiDraft>;
  return {
    slug: `gen-${opts.dayKey}-${opts.levelSlug}-${opts.index}`,
    levelId: opts.levelId,
    type: draft.type,
    difficulty: draft.difficulty,
    prompt: draft.prompt,
    hint: draft.hint,
    imageUrl: withImages.imageUrl ?? null,
    imageUrls: withImages.imageUrls ?? [],
    imagePrompt: withImages.imagePrompt ?? null,
    options: draft.options,
    answer: draft.answer,
    explanation: draft.explanation,
    active: true,
    source: GENERATED_SOURCE,
    dayKey: opts.dayKey,
    status: opts.status,
  };
}

async function countGenerated(levelId: string, dayKey: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(questions)
    .where(
      and(
        eq(questions.levelId, levelId),
        eq(questions.source, GENERATED_SOURCE),
        eq(questions.dayKey, dayKey),
      ),
    );
  return Number(row?.value ?? 0);
}

async function countGeneratedAi(levelId: string, dayKey: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(questions)
    .where(
      and(
        eq(questions.levelId, levelId),
        eq(questions.source, GENERATED_SOURCE),
        eq(questions.dayKey, dayKey),
        inArray(questions.type, [...AI_TYPES]),
      ),
    );
  return Number(row?.value ?? 0);
}

export type GenerateOptions = {
  /** Defaults to the current content day (UTC date). */
  dayKey?: string;
  /** Wall-clock budget in ms before the job stops early (default 50000). */
  deadlineMs?: number;
  /** Max AI questions per level (defaults to env AI_QUESTIONS_PER_LEVEL or 2). */
  aiPerLevel?: number;
};

/**
 * Ensure today's fresh set exists for every level. Safe to call repeatedly.
 */
export async function generateDailyQuestions(opts: GenerateOptions = {}): Promise<GenerationReport> {
  const started = Date.now();
  const dayKey = opts.dayKey ?? contentDayKey();
  const deadline = started + (opts.deadlineMs ?? 50_000);
  const aiPerLevel = opts.aiPerLevel ?? Number(process.env.AI_QUESTIONS_PER_LEVEL ?? 2);
  const aiOn = aiConfigured();
  const aiStatus = process.env.GENERATE_REVIEW_AI === "1" ? STATUS_PENDING : STATUS_APPROVED;

  const levelRows = await db.select().from(levels).orderBy(asc(levels.order));
  const report: GenerationReport = {
    dayKey,
    aiEnabled: aiOn,
    aiStatus,
    levels: [],
    durationMs: 0,
  };

  for (const level of levelRows) {
    const entry: LevelGeneration = { slug: level.slug, templates: 0, ai: 0 };

    /* ---- Templates (free, fast, always available) ---------------------- */
    const existing = await countGenerated(level.id, dayKey);
    const missingTemplates = level.checkpointTotal - existing;
    if (missingTemplates > 0) {
      const drafts = buildTemplateBatch(level.slug, level.order, missingTemplates, dayKey);
      const rows = drafts.map((draft, i) =>
        draftToRow(draft, {
          levelId: level.id,
          dayKey,
          levelSlug: level.slug,
          index: existing + i,
          status: STATUS_APPROVED,
        }),
      );
      await db.insert(questions).values(rows).onConflictDoNothing({ target: questions.slug });
      entry.templates = rows.length;
    }

    /* ---- AI picture questions (optional, best-effort) ------------------ */
    if (aiOn && aiPerLevel > 0 && Date.now() < deadline) {
      const existingAi = await countGeneratedAi(level.id, dayKey);
      const wantAi = aiPerLevel - existingAi;
      if (wantAi > 0) {
        const budget = Math.min(20_000, Math.max(4_000, deadline - Date.now()));
        const aiDrafts = await generateAiQuestions({
          levelTitle: level.title,
          levelOrder: level.order,
          count: wantAi,
          timeoutMs: budget,
        });
        if (aiDrafts.length > 0) {
          const rows = aiDrafts.map((draft, i) =>
            draftToRow(draft, {
              levelId: level.id,
              dayKey,
              levelSlug: level.slug,
              index: 900 + existingAi + i,
              status: aiStatus,
            }),
          );
          await db.insert(questions).values(rows).onConflictDoNothing({ target: questions.slug });
          entry.ai = rows.length;
        }
      }
    }

    report.levels.push(entry);
  }

  report.durationMs = Date.now() - started;
  return report;
}

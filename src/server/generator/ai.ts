/**
 * Optional AI question generator.
 *
 * When an API key is configured (any OpenAI-compatible chat-completions
 * endpoint), this asks a model for fresh picture-based questions and turns them
 * into concrete illustrations. It is deliberately *optional*: with no key, the
 * daily job simply falls back to the template generator + curated bank, so the
 * app always works.
 *
 * Every failure path returns an empty list rather than throwing, so a flaky
 * model or image service never breaks the cron run.
 */
import { z } from "zod";
import type { QuestionOption } from "@/lib/types";
import { generateIllustration } from "./images";
import type { DraftQuestion } from "./templates";

export type AiDraft = DraftQuestion & {
  imageUrl: string | null;
  imageUrls: string[];
  imagePrompt: string | null;
};

/* -------------------------------------------------------------------------- */
/*  Config                                                                    */
/* -------------------------------------------------------------------------- */

function apiKey(): string | undefined {
  return process.env.AI_API_KEY ?? process.env.OPENAI_API_KEY;
}
function baseUrl(): string {
  return (process.env.AI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
}
function model(): string {
  return process.env.AI_MODEL ?? "gpt-4o-mini";
}

/** True when an AI provider is configured. */
export function aiConfigured(): boolean {
  return Boolean(apiKey());
}

/* -------------------------------------------------------------------------- */
/*  Response schema                                                           */
/* -------------------------------------------------------------------------- */

const optionSchema = z.object({
  label: z.string().min(1).max(120),
  glyph: z.string().max(8).optional(),
});

const pictureRiddleSchema = z.object({
  type: z.literal("picture_riddle"),
  difficulty: z.number().int().min(1).max(5),
  prompt: z.string().min(5).max(400),
  hint: z.string().min(3).max(240),
  imagePrompt: z.string().min(5).max(400),
  options: z.array(optionSchema).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(3).max(400),
});

const fourPicsSchema = z.object({
  type: z.literal("four_pics"),
  difficulty: z.number().int().min(1).max(5),
  prompt: z.string().min(5).max(400),
  hint: z.string().min(3).max(240),
  imagePrompts: z.array(z.string().min(5).max(400)).length(4),
  word: z.string().min(3).max(16),
  explanation: z.string().min(3).max(400),
});

const batchSchema = z.object({
  questions: z
    .array(z.discriminatedUnion("type", [pictureRiddleSchema, fourPicsSchema]))
    .min(1)
    .max(6),
});

/** Uppercase A–Z only (mirrors the game's answer normalisation). */
function normalizeWord(input: string): string {
  return input.toUpperCase().replace(/[^A-Z]/g, "");
}

/* -------------------------------------------------------------------------- */
/*  Prompting                                                                 */
/* -------------------------------------------------------------------------- */

const SYSTEM_PROMPT = `You write quiz questions for Nigerian secondary-school students (ages 11-17).
Return ONLY a JSON object: { "questions": [ ... ] } — no prose, no markdown.

Each question is ONE of these two shapes:

1) A picture riddle (one illustration; the student picks one of four options):
{ "type": "picture_riddle", "difficulty": 1-5,
  "prompt": "the question shown to the student",
  "hint": "a short clue",
  "imagePrompt": "a concrete, literal description of ONE illustration to draw",
  "options": [ {"label": "A", "glyph": "optional emoji"}, {"label":"B"}, {"label":"C"}, {"label":"D"} ],
  "correctIndex": 0-3,
  "explanation": "why the answer is correct" }

2) A "4 Pics 1 Word" puzzle (four illustrations that all point to ONE word; the student spells the word):
{ "type": "four_pics", "difficulty": 1-5,
  "prompt": "Four pictures, one word. What is the word?",
  "hint": "a short clue",
  "imagePrompts": ["illustration 1", "illustration 2", "illustration 3", "illustration 4"],
  "word": "UPPERCASE answer, 3-12 letters, A-Z only, no spaces",
  "explanation": "why that word fits all four pictures" }

Rules:
- Child-friendly and safe. Culturally Nigerian where it is natural (markets, jollof rice, harmattan, etc.).
- No trick questions. The answer must be unambiguous.
- "options" must contain exactly four entries with exactly one correct (given by correctIndex).
- "imagePrompts" must contain exactly four entries that clearly and literally depict the idea.`;

function buildUserPrompt(opts: { levelTitle: string; levelOrder: number; count: number }): string {
  return `Create ${opts.count} brand-new questions for a student on level ${opts.levelOrder} of 6 (title: "${opts.levelTitle}").
Mix the two shapes — aim for roughly half "picture_riddle" and half "four_pics".
Make the challenge match the level (level 1 is easiest, level 6 is hardest).
Return the JSON object described in the system message.`;
}

/* -------------------------------------------------------------------------- */
/*  Generation                                                               */
/* -------------------------------------------------------------------------- */

async function callModel(system: string, user: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey()}`,
      },
      body: JSON.stringify({
        model: model(),
        temperature: 0.9,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`AI request failed (${res.status}).`);
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("AI returned no content.");
    return JSON.parse(content);
  } finally {
    clearTimeout(timer);
  }
}

/** Turn one validated model question into a DB-ready draft (images included). */
async function buildDraft(
  q: z.infer<typeof pictureRiddleSchema> | z.infer<typeof fourPicsSchema>,
): Promise<AiDraft | null> {
  const key = `gen-${Date.now().toString(36)}`;

  if (q.type === "picture_riddle") {
    let imageUrl: string;
    try {
      imageUrl = await generateIllustration(q.imagePrompt, key);
    } catch {
      return null;
    }
    const ids = ["a", "b", "c", "d"];
    const options: QuestionOption[] = q.options.map((o, i) => ({
      id: ids[i],
      label: o.label,
      ...(o.glyph ? { glyph: o.glyph } : {}),
    }));
    return {
      type: "picture_riddle",
      difficulty: q.difficulty,
      prompt: q.prompt,
      hint: q.hint,
      options,
      answer: ids[q.correctIndex],
      explanation: q.explanation,
      imageUrl,
      imageUrls: [],
      imagePrompt: q.imagePrompt,
    };
  }

  const imageUrls: string[] = [];
  try {
    for (let i = 0; i < q.imagePrompts.length; i++) {
      imageUrls.push(await generateIllustration(q.imagePrompts[i], `${key}-${i + 1}`));
    }
  } catch {
    return null;
  }
  return {
    type: "four_pics",
    difficulty: q.difficulty,
    prompt: q.prompt,
    hint: q.hint,
    options: [],
    answer: normalizeWord(q.word),
    explanation: q.explanation,
    imageUrl: null,
    imageUrls,
    imagePrompt: q.imagePrompts.join(" | "),
  };
}

/**
 * Ask the model for up to `count` picture-based questions and generate their
 * illustrations. Returns an empty array when AI is not configured or anything
 * fails. `timeoutMs` bounds the model call only; image generation has its own
 * per-image timeout.
 */
export async function generateAiQuestions(opts: {
  levelTitle: string;
  levelOrder: number;
  count: number;
  timeoutMs?: number;
}): Promise<AiDraft[]> {
  if (!aiConfigured() || opts.count <= 0) return [];

  let raw: unknown;
  try {
    raw = await callModel(SYSTEM_PROMPT, buildUserPrompt(opts), opts.timeoutMs ?? 20000);
  } catch {
    return [];
  }

  const parsed = batchSchema.safeParse(raw);
  if (!parsed.success) return [];

  const drafts: AiDraft[] = [];
  for (const q of parsed.data.questions.slice(0, opts.count)) {
    const draft = await buildDraft(q);
    if (draft) drafts.push(draft);
  }
  return drafts;
}

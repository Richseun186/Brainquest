/**
 * Shared, isomorphic types used by both the server and the client.
 * Anything defined here must be safe to ship to the browser.
 */

export const QUESTION_TYPES = [
  "picture_riddle",
  "four_pics",
  "pattern_sequence",
  "logic_number",
  "word_scramble",
  "odd_one_out",
  "spot_difference",
  "maths_fun",
  "quantitative_reasoning",
  "synonym",
  "antonym",
  "figure_of_speech",
  "sentence_fill",
] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Record<QuestionType, { label: string; emoji: string; blurb: string }> = {
  picture_riddle: { label: "Picture Riddle", emoji: "🖼️", blurb: "What do you see?" },
  four_pics: { label: "4 Pics 1 Word", emoji: "🧩", blurb: "Four pictures, one word" },
  pattern_sequence: { label: "Pattern Puzzle", emoji: "🔁", blurb: "What comes next?" },
  logic_number: { label: "Logic & Numbers", emoji: "🔢", blurb: "Crack the code" },
  word_scramble: { label: "Word Scramble", emoji: "🔤", blurb: "Unjumble the letters" },
  odd_one_out: { label: "Odd One Out", emoji: "🕵️", blurb: "Spot the stranger" },
  spot_difference: { label: "Spot the Difference", emoji: "🔍", blurb: "Two pictures, one change" },
  maths_fun: { label: "Maths Fun", emoji: "➕", blurb: "Play with numbers" },
  quantitative_reasoning: { label: "Quantitative Reasoning", emoji: "🧮", blurb: "Think with numbers and patterns" },
  synonym: { label: "Synonyms", emoji: "🔁", blurb: "Which word means the same?" },
  antonym: { label: "Antonyms", emoji: "↔️", blurb: "Which word means the opposite?" },
  figure_of_speech: { label: "Figures of Speech", emoji: "🎭", blurb: "Name the expression" },
  sentence_fill: { label: "Fill in the Blank", emoji: "✍️", blurb: "Complete the sentence" },
};

export const HELP_TYPES = ["hint", "fifty_fifty", "skip"] as const;
export type HelpType = (typeof HELP_TYPES)[number];

export const HELP_META: Record<HelpType, { label: string; emoji: string; description: string }> = {
  hint: { label: "Hint", emoji: "💡", description: "Get a nudge in the right direction." },
  fifty_fifty: { label: "50/50", emoji: "✂️", description: "Remove two wrong options." },
  skip: { label: "Skip", emoji: "⏭️", description: "Skip this question without losing your streak." },
};

/** A single selectable answer. `id` is the stable key, `label` is what the student reads. */
export type QuestionOption = {
  id: string;
  label: string;
  /** Optional emoji / short glyph rendered large on the answer button. */
  glyph?: string;
};

export const LEVEL_SLUGS = ["jss1", "jss2", "jss3", "ss1", "ss2", "ss3"] as const;
export type LevelSlug = (typeof LEVEL_SLUGS)[number];

/**
 * The shape of a question as it is sent to the browser.
 * Note: the correct `answer`, `explanation` are deliberately NOT included —
 * they only arrive after the student submits (see `AnswerResult`).
 */
export type PublicQuestion = {
  id: string;
  type: QuestionType;
  difficulty: number;
  prompt: string;
  imageUrl: string | null;
  /** Full option list, or a reduced list when a 50/50 help was applied. */
  options: QuestionOption[];
  /**
   * The four illustrations for a "4 Pics 1 Word" question (empty for other types).
   * Safe to ship to the client — they are the puzzle, not the answer.
   */
  imageUrls: string[];
  /** Text descriptions for the four clue pictures (used as a fallback when no image URLs are set). */
  imagePrompt?: string | null;
  /** The shuffled letter bank for a "4 Pics 1 Word" question. */
  letters?: string[];
  /** How many letter slots to show for a "4 Pics 1 Word" question. */
  wordLength?: number;
  order: number;
  total: number;
};

/** Returned by the submit-answer server action. */
export type AnswerResult = {
  correct: boolean;
  /** The option id that was correct. */
  correctOptionId: string;
  explanation: string;
  /** Running session score. */
  correctCount: number;
  totalAnswered: number;
  xpAwarded: number;
  /** True when this answer completed the level checkpoint. */
  checkpointMet: boolean;
  /** True when the session is finished (passed or out of questions). */
  sessionComplete: boolean;
  /** Set when the session just unlocked the next level. */
  unlocked?: { slug: LevelSlug; title: string; badgeEmoji: string };
  /** The next question to render, or null when the session is complete. */
  nextQuestion: PublicQuestion | null;
};

/** Returned by the use-help server action. */
export type HelpResult =
  | { kind: "hint"; hint: string; helpsRemaining: HelpsRemaining }
  | { kind: "fifty_fifty"; optionIds: string[]; helpsRemaining: HelpsRemaining }
  | { kind: "skip"; nextQuestion: PublicQuestion | null; helpsRemaining: HelpsRemaining };

/** The three helps share ONE daily pool of `max` (3) uses. */
export type HelpsRemaining = {
  /** Remaining helps in the shared daily pool. */
  total: number;
  /** The size of the pool (3). */
  max: number;
  /** How many of each help type were used today (analytics + icons). */
  used: Record<HelpType, number>;
};

export type LevelSummary = {
  id: string;
  slug: LevelSlug;
  order: number;
  title: string;
  badgeEmoji: string;
  description: string | null;
  checkpointTarget: number;
  checkpointTotal: number;
  state: "locked" | "current" | "unlocked";
  bestCorrect: number;
  passedToday: boolean;
};

export type LeaderboardRow = {
  rank: number;
  userId: string;
  nickname: string;
  avatarEmoji: string;
  xp: number;
  streak: number;
  isMe?: boolean;
};

export type DailyStatus = {
  dayKey: string;
  timezone: string;
  checkpointMet: boolean;
  correctCount: number;
  questionsAttempted: number;
  checkpointTarget: number;
  checkpointTotal: number;
  helpsRemaining: HelpsRemaining;
  xp: number;
  streak: number;
  longestStreak: number;
};

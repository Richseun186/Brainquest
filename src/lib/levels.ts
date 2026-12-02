import type { LevelSlug } from "./types";

/**
 * The six levels, easiest → hardest. This is the single source of truth used by
 * the seed script and as a fallback when the DB is unreachable.
 */
export const LEVEL_DEFINITIONS: Array<{
  slug: LevelSlug;
  order: number;
  title: string;
  badgeEmoji: string;
  description: string;
  checkpointTarget: number;
  checkpointTotal: number;
  rewardXp: number;
  accent: string; // tailwind gradient stops
}> = [
  {
    slug: "jss1",
    order: 1,
    title: "Curious Cub",
    badgeEmoji: "🐣",
    description: "Warm-up riddles to wake up your brain.",
    checkpointTarget: 8,
    checkpointTotal: 10,
    rewardXp: 100,
    accent: "from-emerald-400 to-teal-500",
  },
  {
    slug: "jss2",
    order: 2,
    title: "Puzzle Explorer",
    badgeEmoji: "🧭",
    description: "Patterns and sequences that need a closer look.",
    checkpointTarget: 8,
    checkpointTotal: 10,
    rewardXp: 150,
    accent: "from-sky-400 to-brand-500",
  },
  {
    slug: "jss3",
    order: 3,
    title: "Logic Ranger",
    badgeEmoji: "🛡️",
    description: "Shield your streak with sharp reasoning.",
    checkpointTarget: 8,
    checkpointTotal: 10,
    rewardXp: 200,
    accent: "from-indigo-400 to-grape",
  },
  {
    slug: "ss1",
    order: 4,
    title: "Mind Hunter",
    badgeEmoji: "🏹",
    description: "Hunt the answer across trickier clues.",
    checkpointTarget: 8,
    checkpointTotal: 10,
    rewardXp: 260,
    accent: "from-fuchsia-400 to-purple-600",
  },
  {
    slug: "ss2",
    order: 5,
    title: "Brain Titan",
    badgeEmoji: "⚡",
    description: "Lightning-fast logic for big brains.",
    checkpointTarget: 8,
    checkpointTotal: 10,
    rewardXp: 340,
    accent: "from-amber-400 to-orange-500",
  },
  {
    slug: "ss3",
    order: 6,
    title: "Grand Genius",
    badgeEmoji: "👑",
    description: "The final exam of wits. Prove you are a genius.",
    checkpointTarget: 8,
    checkpointTotal: 10,
    rewardXp: 450,
    accent: "from-rose-400 to-coral",
  },
];

export const LEVEL_BY_SLUG = Object.fromEntries(
  LEVEL_DEFINITIONS.map((l) => [l.slug, l]),
) as Record<LevelSlug, (typeof LEVEL_DEFINITIONS)[number]>;

export const MAX_LEVEL_ORDER = LEVEL_DEFINITIONS.length;

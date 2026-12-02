import { Redis } from "@upstash/redis";
import { requiredEnv } from "@/server/env";
import { msUntilNextLocalDay } from "@/lib/day";

let _redis: Redis | null = null;

/** Lazily constructed Upstash Redis client (REST based, edge friendly). */
export function getRedis(): Redis {
  if (!_redis) {
    _redis = new Redis({
      url: requiredEnv("UPSTASH_REDIS_REST_URL"),
      token: requiredEnv("UPSTASH_REDIS_REST_TOKEN"),
    });
  }
  return _redis;
}

/* -------------------------------------------------------------------------- */
/*  Key namespace                                                             */
/* -------------------------------------------------------------------------- */

/**
 * All Redis keys are namespaced by day so they expire on their own at the end
 * of the user's local day — this is what resets the daily helps automatically.
 */
export const redisKeys = {
  /** Integer counter of helps used today: brainquest:helps:{userId}:{dayKey} */
  helps: (userId: string, dayKey: string) => `bq:helps:${userId}:${dayKey}`,
  /** Hash of which helps were used: { hint: 1, fifty_fifty: 0, skip: 1 } */
  helpsDetail: (userId: string, dayKey: string) => `bq:helps:detail:${userId}:${dayKey}`,
  /** Rate limiting buckets. */
  rate: (bucket: string, id: string) => `bq:rl:${bucket}:${id}`,
  /** Leaderboard sorted sets: global, school:<id>, class:<id>. */
  leaderboard: (scope: string) => `bq:lb:${scope}`,
  /** Daily leaderboard sorted sets. */
  leaderboardDaily: (scope: string, dayKey: string) => `bq:lb:${scope}:${dayKey}`,
  /** Per-user daily XP. */
  userXp: (userId: string) => `bq:xp:${userId}`,
} as const;

/**
 * TTL (in seconds) for a per-day key: enough to comfortably outlive the user's
 * next local midnight, with an hour of slack and a 26h ceiling. Because every
 * key is namespaced by `dayKey` anyway, a slightly generous TTL is harmless —
 * this is what makes the daily helps "reset by themselves".
 */
export function secondsUntilEndOfDayKey(timeZone: string, now: Date = new Date()): number {
  const msLeft = msUntilNextLocalDay(timeZone, now) + 60 * 60 * 1000;
  return Math.min(Math.max(Math.round(msLeft / 1000), 3600), 26 * 60 * 60);
}

import { Redis } from "@upstash/redis";
import { optionalEnv } from "@/server/env";
import { msUntilNextLocalDay } from "@/lib/day";

let _redis: Redis | null = null;

/**
 * Lazily constructed Upstash Redis client (REST based, edge friendly).
 *
 * Accepts either the Upstash variable names (`UPSTASH_REDIS_REST_URL` /
 * `UPSTASH_REDIS_REST_TOKEN`) or the ones Vercel's KV integration injects
 * (`KV_REST_API_URL` / `KV_REST_API_TOKEN`), so the same build works whichever
 * way the database was connected.
 */
export function getRedis(): Redis {
  if (!_redis) {
    const url = optionalEnv("UPSTASH_REDIS_REST_URL") ?? optionalEnv("KV_REST_API_URL");
    const token = optionalEnv("UPSTASH_REDIS_REST_TOKEN") ?? optionalEnv("KV_REST_API_TOKEN");
    if (!url || !token) {
      throw new Error(
        "Missing Redis credentials. Set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN " +
          "(or KV_REST_API_URL + KV_REST_API_TOKEN).",
      );
    }
    _redis = new Redis({ url, token });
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

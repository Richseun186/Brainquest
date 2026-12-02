import { getRedis, redisKeys } from "@/server/redis";

export type RateLimitResult = {
  success: boolean;
  limit: number;
  remaining: number;
  resetSec: number;
};

/**
 * Fixed-window rate limiter backed by Upstash Redis.
 *
 * Uses a single INCR + EXPIRE pair so it costs one round trip and works on the
 * edge runtime. Keys are namespaced (`bq:rl:{bucket}:{id}`).
 */
export async function rateLimit(opts: {
  bucket: string;
  id: string;
  limit: number;
  windowSec: number;
}): Promise<RateLimitResult> {
  const { bucket, id, limit, windowSec } = opts;
  const redis = getRedis();
  const key = redisKeys.rate(bucket, id);

  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, windowSec);
  }

  let resetSec = windowSec;
  if (count > limit) {
    const ttl = await redis.ttl(key);
    resetSec = ttl > 0 ? ttl : windowSec;
  }

  return {
    success: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetSec,
  };
}

/** Sensible presets used across the app. */
export const RATE_LIMITS = {
  /** Answer submissions: 40 answers / minute per user — plenty for a session. */
  submitAnswer: { bucket: "answer", limit: 40, windowSec: 60 },
  /** Use of a help: 10 / minute per user. */
  useHelp: { bucket: "help", limit: 10, windowSec: 60 },
  /** Starting a session: 12 / minute per user. */
  startSession: { bucket: "session", limit: 12, windowSec: 60 },
  /** Admin writes: 60 / minute per admin. */
  adminWrite: { bucket: "admin", limit: 60, windowSec: 60 },
  /** Magic-link / auth attempts by IP. */
  auth: { bucket: "auth", limit: 20, windowSec: 60 },
} as const;

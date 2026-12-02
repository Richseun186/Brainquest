import { and, eq, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { helpUsage } from "@/server/db/schema";
import { getRedis, redisKeys, secondsUntilEndOfDayKey } from "@/server/redis";
import { HELP_TYPES, type HelpType, type HelpsRemaining } from "@/lib/types";
import { MAX_HELPS_PER_DAY } from "@/server/game";

const MAX = MAX_HELPS_PER_DAY;

/**
 * Read the student's remaining helps for their current local day.
 *
 * The source of truth is Redis (a per-user, per-day key that expires by itself
 * at the end of the user's local day). Postgres `help_usage` is a mirror for
 * reporting.
 */
export async function getHelpsRemaining(
  userId: string,
  dayKey: string,
  timezone: string,
): Promise<HelpsRemaining> {
  const redis = getRedis();
  const usedRaw = (await redis.hgetall<Record<string, number | string>>(
    redisKeys.helpsDetail(userId, dayKey),
  )) ?? {};

  const used = { hint: 0, fifty_fifty: 0, skip: 0 } as Record<HelpType, number>;
  for (const type of HELP_TYPES) {
    used[type] = Number(usedRaw[type] ?? 0) || 0;
  }

  const total = Number(await redis.get<number>(redisKeys.helps(userId, dayKey))) || 0;
  const remaining = Math.max(0, MAX - total);
  void timezone;

  return { total: remaining, max: MAX, used };
}

export type ConsumeHelpOutcome =
  | { ok: true; remaining: number }
  | { ok: false; remaining: number; reason: "exhausted" };

/**
 * Atomically spend one help from the shared daily pool.
 *
 * `INCR` on the pool counter is the atomic guard, so two taps from a flaky
 * mobile connection can never spend two helps for one intended action.
 */
export async function consumeHelp(
  userId: string,
  dayKey: string,
  timezone: string,
  helpType: HelpType,
): Promise<ConsumeHelpOutcome> {
  const redis = getRedis();
  const poolKey = redisKeys.helps(userId, dayKey);
  const detailKey = redisKeys.helpsDetail(userId, dayKey);
  const ttl = secondsUntilEndOfDayKey(timezone);

  const usedNow = await redis.incr(poolKey);
  if (usedNow === 1) {
    await redis.expire(poolKey, ttl);
  }

  if (usedNow > MAX) {
    // Pool already exhausted — put the token back so the count stays truthful.
    await redis.decr(poolKey);
    return { ok: false, remaining: 0, reason: "exhausted" };
  }

  await redis.hincrby(detailKey, helpType, 1);
  await redis.expire(detailKey, ttl);

  // Best-effort mirror to Postgres (never block the player on it).
  void db
    .insert(helpUsage)
    .values({ userId, dayKey, helpType, usedCount: 1 })
    .onConflictDoUpdate({
      target: [helpUsage.userId, helpUsage.dayKey, helpUsage.helpType],
      set: { usedCount: sql`${helpUsage.usedCount} + 1`, updatedAt: new Date() },
    })
    .catch(() => undefined);

  return { ok: true, remaining: MAX - usedNow };
}

/** Reporting helper for the admin dashboard. */
export async function getHelpUsageForDay(userId: string, dayKey: string) {
  return db
    .select()
    .from(helpUsage)
    .where(and(eq(helpUsage.userId, userId), eq(helpUsage.dayKey, dayKey)));
}

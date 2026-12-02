import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { dailyProgress, leaderboardSnapshots, users } from "@/server/db/schema";
import { DEFAULT_TIMEZONE, dayKeyFor, isValidTimeZone } from "@/lib/day";
import { snapshotLeaderboards } from "@/server/leaderboard";
import { isCronAuthorized } from "@/server/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* -------------------------------------------------------------------------- */
/*  Handler                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Triggered hourly by an external scheduler (see README). For every timezone
 * currently sitting in its first hour of the day (i.e. the user's local day
 * *just* ended):
 *
 *  • finalises yesterday's `daily_progress` row
 *  • resets the streak to 0 when the checkpoint was missed
 *    (progress "resets to the start of the current level" simply by starting a
 *     fresh, empty day record — the unlocked level itself is never taken away)
 *  • snapshots the daily leaderboards into Postgres
 *
 * Helps reset on their own because the Redis keys are namespaced by day key and
 * carry a TTL that outlives the user's local midnight.
 */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const timezoneRows = await db.selectDistinct({ timezone: users.timezone }).from(users);
  const summary: Array<{ timezone: string; dayKey: string; checked: number; reset: number }> = [];
  const dayKeysToSnapshot = new Set<string>();

  for (const row of timezoneRows) {
    const tz = isValidTimeZone(row.timezone) ? row.timezone : DEFAULT_TIMEZONE;

    // Only process a timezone during its local 00:00–00:59 hour so each user is
    // handled exactly once per day.
    const localHour = Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(now),
    );
    if (localHour !== 0) continue;

    const yesterday = dayKeyFor(new Date(now.getTime() - 24 * 60 * 60 * 1000), tz);

    const rows = await db
      .select({
        id: users.id,
        streak: users.streak,
        longestStreak: users.longestStreak,
        progressId: dailyProgress.id,
        checkpointMet: dailyProgress.checkpointMet,
        finalizedAt: dailyProgress.finalizedAt,
      })
      .from(users)
      .leftJoin(
        dailyProgress,
        and(eq(dailyProgress.userId, users.id), eq(dailyProgress.dayKey, yesterday)),
      )
      .where(eq(users.timezone, row.timezone));

    let resetCount = 0;
    for (const u of rows) {
      if (!u.progressId) continue; // never played — nothing to finalise
      if (u.finalizedAt) continue; // already handled

      if (!u.checkpointMet && u.streak !== 0) {
        await db
          .update(users)
          .set({ streak: 0, updatedAt: now })
          .where(eq(users.id, u.id));
        resetCount++;
      }
      const newLongest = Math.max(u.longestStreak, u.checkpointMet ? u.streak : 0);
      if (newLongest !== u.longestStreak) {
        await db.update(users).set({ longestStreak: newLongest, updatedAt: now }).where(eq(users.id, u.id));
      }
      await db.update(dailyProgress).set({ finalizedAt: now }).where(eq(dailyProgress.id, u.progressId));
    }

    dayKeysToSnapshot.add(yesterday);
    summary.push({ timezone: tz, dayKey: yesterday, checked: rows.length, reset: resetCount });
  }

  let snapshotted = 0;
  for (const dayKey of dayKeysToSnapshot) {
    const [existing] = await db
      .select({ id: leaderboardSnapshots.id })
      .from(leaderboardSnapshots)
      .where(eq(leaderboardSnapshots.dayKey, dayKey))
      .limit(1);
    if (existing) continue; // already snapshotted for this day
    snapshotted += await snapshotLeaderboards(dayKey);
  }

  return NextResponse.json({ ok: true, ranAt: now.toISOString(), summary, snapshotted });
}

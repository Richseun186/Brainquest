import { eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import { leaderboardSnapshots, users } from "@/server/db/schema";
import { getRedis, redisKeys, secondsUntilEndOfDayKey } from "@/server/redis";
import type { LeaderboardRow } from "@/lib/types";

export type LeaderboardScope =
  | { kind: "global" }
  | { kind: "school"; id: string }
  | { kind: "class"; id: string };

export function scopeKey(scope: LeaderboardScope): string {
  switch (scope.kind) {
    case "global":
      return "global";
    case "school":
      return `school:${scope.id}`;
    case "class":
      return `class:${scope.id}`;
  }
}

/**
 * Add XP to every leaderboard the student belongs to.
 * Redis sorted sets are the live source; Postgres gets a daily snapshot.
 */
export async function addXpToLeaderboards(args: {
  userId: string;
  schoolId: string | null;
  classId: string | null;
  dayKey: string;
  timezone: string;
  xp: number;
}): Promise<void> {
  if (args.xp <= 0) return;
  const redis = getRedis();
  const scopes: string[] = ["global"];
  if (args.schoolId) scopes.push(`school:${args.schoolId}`);
  if (args.classId) scopes.push(`class:${args.classId}`);

  const pipeline = redis.pipeline();
  for (const scope of scopes) {
    pipeline.zincrby(redisKeys.leaderboard(scope), args.xp, args.userId);
    pipeline.zincrby(redisKeys.leaderboardDaily(scope, args.dayKey), args.xp, args.userId);
  }
  await pipeline.exec();

  const ttl = secondsUntilEndOfDayKey(args.timezone) + 48 * 60 * 60;
  await Promise.all(
    scopes.map((scope) => redis.expire(redisKeys.leaderboardDaily(scope, args.dayKey), ttl)),
  );
}

/**
 * Read a leaderboard. When `daily` is true the score is today's XP, otherwise
 * the all-time total.
 */
export async function getLeaderboard(
  scope: LeaderboardScope,
  opts: { daily?: boolean; dayKey?: string; limit?: number; meId?: string | null } = {},
): Promise<LeaderboardRow[]> {
  const { daily = false, dayKey = "", limit = 50, meId = null } = opts;
  const redis = getRedis();
  const key = daily
    ? redisKeys.leaderboardDaily(scopeKey(scope), dayKey)
    : redisKeys.leaderboard(scopeKey(scope));

  const raw = (await redis.zrange<string[]>(key, 0, limit - 1, {
    rev: true,
    withScores: true,
  })) as unknown as (string | number)[];

  // Upstash returns a flat array: [member, score, member, score, ...]
  const pairs: Array<{ userId: string; score: number }> = [];
  for (let i = 0; i < raw.length; i += 2) {
    pairs.push({ userId: String(raw[i]), score: Number(raw[i + 1]) });
  }
  if (pairs.length === 0 && meId) return [];

  const ids = pairs.map((p) => p.userId);
  const profileRows = ids.length
    ? await db
        .select({
          id: users.id,
          nickname: users.nickname,
          avatarEmoji: users.avatarEmoji,
          streak: users.streak,
        })
        .from(users)
        .where(inArray(users.id, ids))
    : [];
  const byId = new Map(profileRows.map((r) => [r.id, r]));

  const rows: LeaderboardRow[] = [];
  pairs.forEach((p, index) => {
    const profile = byId.get(p.userId);
    if (!profile) return;
    rows.push({
      rank: index + 1,
      userId: p.userId,
      nickname: profile.nickname ?? "Player",
      avatarEmoji: profile.avatarEmoji ?? "🦉",
      xp: p.score,
      streak: profile.streak,
      isMe: meId === p.userId,
    });
  });

  // If the signed-in student isn't in the top slice, append their row.
  if (meId && !rows.some((r) => r.isMe)) {
    const score = Number((await redis.zscore(key, meId)) ?? 0);
    if (score > 0) {
      const [mine] = await db
        .select({ nickname: users.nickname, avatarEmoji: users.avatarEmoji, streak: users.streak })
        .from(users)
        .where(eq(users.id, meId))
        .limit(1);
      const rank = Number(await redis.zrevrank(key, meId));
      rows.push({
        rank: Number.isFinite(rank) ? rank + 1 : rows.length + 1,
        userId: meId,
        nickname: mine?.nickname ?? "You",
        avatarEmoji: mine?.avatarEmoji ?? "🦉",
        xp: score,
        streak: mine?.streak ?? 0,
        isMe: true,
      });
    }
  }

  return rows;
}

/**
 * Persist a snapshot of the current top students to Postgres (called by cron).
 * Redis stays the fast read path; Postgres keeps the history for analytics and
 * survives a Redis flush.
 */
export async function snapshotLeaderboards(dayKey: string): Promise<number> {
  const scopes: LeaderboardScope[] = [{ kind: "global" }];
  const allSchools = await db.selectDistinct({ id: users.schoolId }).from(users);
  const allClasses = await db.selectDistinct({ id: users.classId }).from(users);
  for (const s of allSchools) if (s.id) scopes.push({ kind: "school", id: s.id });
  for (const c of allClasses) if (c.id) scopes.push({ kind: "class", id: c.id });

  let written = 0;
  for (const scope of scopes) {
    const rows = await getLeaderboard(scope, { daily: true, dayKey, limit: 50 });
    if (rows.length === 0) continue;
    await db.insert(leaderboardSnapshots).values(
      rows.map((r) => ({
        scope: scope.kind,
        scopeId: scope.kind === "global" ? null : scope.id,
        dayKey,
        userId: r.userId,
        rank: r.rank,
        xp: r.xp,
        streak: r.streak,
      })),
    );
    written += rows.length;
  }
  return written;
}

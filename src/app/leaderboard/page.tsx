import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { AppShell, type ShellUser } from "@/components/app-shell";
import { currentDayKey } from "@/lib/day";
import { cn } from "@/lib/utils";
import { getProfile, timezoneOf } from "@/server/data/profile";
import { db } from "@/server/db";
import { classes, schools } from "@/server/db/schema";
import { getLeaderboard, type LeaderboardScope } from "@/server/leaderboard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leaderboard" };

const MEDALS = ["🥇", "🥈", "🥉"];

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; range?: string }>;
}) {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/leaderboard");

  const sp = await searchParams;
  const timezone = timezoneOf(profile);
  const dayKey = currentDayKey(timezone);

  const wantsScope = sp.scope === "school" || sp.scope === "class" ? sp.scope : "global";
  const range = sp.range === "all" ? "all" : "daily";

  // Resolve names for the tabs and drop scopes the student does not belong to.
  const [schoolRow] = profile.schoolId
    ? await db.select({ name: schools.name }).from(schools).where(eq(schools.id, profile.schoolId)).limit(1)
    : [];
  const [classRow] = profile.classId
    ? await db.select({ name: classes.name }).from(classes).where(eq(classes.id, profile.classId)).limit(1)
    : [];

  const scope: LeaderboardScope =
    wantsScope === "school" && profile.schoolId
      ? { kind: "school", id: profile.schoolId }
      : wantsScope === "class" && profile.classId
        ? { kind: "class", id: profile.classId }
        : { kind: "global" };

  const rows = await getLeaderboard(scope, {
    daily: range === "daily",
    dayKey,
    meId: profile.id,
    limit: 50,
  });

  const user: ShellUser = {
    nickname: profile.nickname,
    avatarEmoji: profile.avatarEmoji,
    xp: profile.xp,
    streak: profile.streak,
    isAdmin: profile.role === "admin",
  };

  const scopeTabs = [
    { key: "global", label: "🌍 Global" },
    ...(profile.schoolId ? [{ key: "school", label: `🏫 ${schoolRow?.name ?? "My school"}` }] : []),
    ...(profile.classId ? [{ key: "class", label: `👥 ${classRow?.name ?? "My class"}` }] : []),
  ];
  const activeScopeKey = scope.kind;

  return (
    <AppShell user={user}>
      <section className="card p-5">
        <h1 className="font-display text-2xl font-extrabold">Leaderboard 🏆</h1>
        <p className="mt-1 text-sm muted">
          {range === "daily" ? "Today's" : "All-time"} XP across{" "}
          {scope.kind === "global" ? "everyone" : scope.kind === "school" ? "your school" : "your class"}.
        </p>

        {/* Range toggle */}
        <div className="mt-3 inline-flex rounded-2xl bg-[rgb(var(--surface-2))] p-1 ring-1 ring-black/5 dark:ring-white/10">
          {(["daily", "all"] as const).map((r) => (
            <Link
              key={r}
              href={`/leaderboard?scope=${activeScopeKey}&range=${r}`}
              className={cn(
                "focus-ring rounded-xl px-4 py-2 text-sm font-extrabold",
                range === r ? "bg-brand-500 text-white shadow" : "muted",
              )}
            >
              {r === "daily" ? "Today" : "All time"}
            </Link>
          ))}
        </div>

        {/* Scope toggle */}
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
          {scopeTabs.map((tab) => (
            <Link
              key={tab.key}
              href={`/leaderboard?scope=${tab.key}&range=${range}`}
              className={cn(
                "focus-ring shrink-0 rounded-full px-4 py-2 text-sm font-extrabold ring-1",
                activeScopeKey === tab.key
                  ? "bg-gradient-to-br from-brand-400 to-brand-600 text-white ring-transparent"
                  : "bg-[rgb(var(--surface-2))] muted ring-black/10 dark:ring-white/15",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </div>
      </section>

      {rows.length === 0 ? (
        <section className="card mt-4 p-8 text-center">
          <p className="text-4xl" aria-hidden>
            🌱
          </p>
          <h2 className="mt-2 font-display text-xl font-extrabold">No scores yet</h2>
          <p className="mt-1 text-sm muted">
            Be the first to earn XP {range === "daily" ? "today" : ""}! Play a level to put your name on the board.
          </p>
          <Link href="/map" className="btn-primary focus-ring mt-4">
            🗺️ Start playing
          </Link>
        </section>
      ) : (
        <ol className="mt-4 space-y-2">
          {rows.map((row) => {
            const medal = row.rank <= 3 ? MEDALS[row.rank - 1] : null;
            return (
              <li
                key={row.userId}
                className={cn(
                  "flex items-center gap-3 rounded-3xl p-3 shadow-elev-1 ring-1",
                  row.isMe
                    ? "bg-gradient-to-r from-brand-500/15 to-transparent ring-brand-400"
                    : "bg-[rgb(var(--surface))] ring-black/5 dark:ring-white/10",
                )}
              >
                <span className="flex w-9 shrink-0 justify-center text-lg font-extrabold">
                  {medal ?? `#${row.rank}`}
                </span>
                <span className="text-2xl" aria-hidden>
                  {row.avatarEmoji}
                </span>
                <span className="min-w-0 flex-1 truncate font-extrabold">
                  {row.nickname}
                  {row.isMe ? <span className="ml-1 chip bg-brand-500 text-white">You</span> : null}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-extrabold text-amber-600 dark:text-amber-300">⭐ {row.xp}</span>
                  <span className="block text-xs font-bold muted">🔥 {row.streak}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <p className="mt-4 text-center text-xs muted">
        Scores update live as students answer. Leaderboards are snapshot to the database every night.
      </p>
    </AppShell>
  );
}

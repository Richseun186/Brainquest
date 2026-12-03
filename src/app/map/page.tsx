import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell, type ShellUser } from "@/components/app-shell";
import { HelpIcons } from "@/components/help-icons";
import { LevelPath } from "@/components/level-path";
import { ProgressBar } from "@/components/progress-bar";
import { TryAgainCard } from "@/components/try-again-card";
import { TimezoneSync } from "@/components/timezone-sync";
import { LEVEL_BY_SLUG } from "@/lib/levels";
import { currentDayKey } from "@/lib/day";
import { getProfile, timezoneOf } from "@/server/data/profile";
import { getLevelMap, getSessionsForDay } from "@/server/game";
import { getHelpsRemaining } from "@/server/helps";
import type { LevelSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Level map" };

export default async function MapPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/map");

  const timezone = timezoneOf(profile);
  const dayKey = currentDayKey(timezone);

  const [baseLevels, sessions, helps] = await Promise.all([
    getLevelMap(profile.currentLevelOrder),
    getSessionsForDay(profile.id, dayKey),
    getHelpsRemaining(profile.id, dayKey, timezone),
  ]);

  const byLevel = new Map(sessions.map((s) => [s.levelId, s]));
  const levels: LevelSummary[] = baseLevels.map((level) => {
    const session = byLevel.get(level.id);
    return {
      ...level,
      passedToday: Boolean(session?.passed),
      bestCorrect: session?.correctCount ?? 0,
    };
  });

  const currentLevel = levels.find((l) => l.state === "current");
  const currentSession = currentLevel ? byLevel.get(currentLevel.id) : undefined;
  const showTryAgain = currentSession?.status === "failed";
  const showUnlocked = currentSession?.status === "passed";

  const totalLevels = levels.length;
  const passedToday = levels.filter((l) => l.passedToday).length;
  const unlockedCount = levels.filter((l) => l.state !== "locked").length;

  const user: ShellUser = {
    nickname: profile.nickname,
    avatarEmoji: profile.avatarEmoji,
    xp: profile.xp,
    streak: profile.streak,
    isAdmin: profile.role === "admin",
  };

  return (
    <AppShell user={user}>
      <TimezoneSync serverTimezone={timezone} signedIn />

      {/* Daily header */}
      <section className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold">Today&apos;s quest 🗺️</h1>
            <p className="text-sm muted">
              {currentLevel
                ? `You are on ${LEVEL_BY_SLUG[currentLevel.slug]?.title ?? currentLevel.title} ${currentLevel.badgeEmoji}`
                : "Pick a level to play."}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold uppercase tracking-wide muted">Helps left today</p>
            <HelpIcons helps={helps} className="mt-1 justify-end" />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <span className="chip bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200">
            🔥 {profile.streak} day streak
          </span>
          <span className="chip bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
            ⭐ {profile.xp} XP
          </span>
          <span className="chip bg-brand-500/10 text-brand-600 dark:text-brand-300">
            🏅 Best streak {profile.longestStreak}
          </span>
        </div>

        {/* Progress */}
        <div className="mt-4 space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs font-bold muted">
              <span>Today&apos;s quest</span>
              <span>
                {passedToday} of {totalLevels} levels passed
              </span>
            </div>
            <ProgressBar
              value={passedToday}
              max={totalLevels}
              tone="mint"
              className="mt-1.5"
              label="Levels passed today"
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 text-xs font-bold muted">
              <span>Adventure</span>
              <span>
                {unlockedCount} of {totalLevels} levels unlocked
              </span>
            </div>
            <ProgressBar
              value={unlockedCount}
              max={totalLevels}
              tone="brand"
              className="mt-1.5"
              label="Levels unlocked"
            />
          </div>
        </div>
      </section>

      {/* Checklist result banner */}
      {showUnlocked ? (
        <section className="card mt-4 flex items-center gap-3 border-l-4 border-emerald-400 p-4">
          <span className="text-3xl" aria-hidden>
            🎉
          </span>
          <div>
            <h2 className="font-display text-lg font-extrabold">Checkpoint met!</h2>
            <p className="text-sm muted">
              You passed {currentLevel?.title} today. Keep your streak alive tomorrow.
            </p>
          </div>
        </section>
      ) : null}

      {showTryAgain && currentLevel ? (
        <TryAgainCard
          levelTitle={currentLevel.title}
          correctCount={currentSession?.correctCount ?? 0}
          target={currentLevel.checkpointTarget}
          streak={profile.streak}
        />
      ) : (
        <>
          <h2 className="mt-6 font-display text-xl font-extrabold">The path</h2>
          <p className="text-sm muted">Tap an unlocked level to play today&apos;s questions.</p>
          <LevelPath levels={levels} />
        </>
      )}

      <div className="mt-6 flex justify-center">
        <Link href="/leaderboard" className="btn-ghost focus-ring">
          🏆 See today&apos;s leaderboard
        </Link>
      </div>
    </AppShell>
  );
}

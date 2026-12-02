import { notFound, redirect } from "next/navigation";
import { AppShell, type ShellUser } from "@/components/app-shell";
import { TimezoneSync } from "@/components/timezone-sync";
import { LEVEL_BY_SLUG } from "@/lib/levels";
import { currentDayKey } from "@/lib/day";
import { getProfile, timezoneOf } from "@/server/data/profile";
import { getCurrentQuestion, getLevelBySlug, getOrCreateSession } from "@/server/game";
import { getHelpsRemaining } from "@/server/helps";
import type { LevelSlug } from "@/lib/types";
import { PlayClient } from "./play-client";

export const dynamic = "force-dynamic";

export default async function PlayPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const profile = await getProfile();
  if (!profile) redirect(`/signin?next=/play/${slug}`);

  const level = await getLevelBySlug(slug);
  if (!level) notFound();

  // A level above the student's unlocked tier is not playable yet.
  if (level.order > profile.currentLevelOrder) redirect("/map");

  const timezone = timezoneOf(profile);
  const dayKey = currentDayKey(timezone);

  const session = await getOrCreateSession(profile.id, level, dayKey);
  const [question, helps] = await Promise.all([
    getCurrentQuestion(session),
    getHelpsRemaining(profile.id, dayKey, timezone),
  ]);

  const def = LEVEL_BY_SLUG[level.slug as LevelSlug];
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
      <PlayClient
        level={{
          slug: level.slug as LevelSlug,
          title: level.title,
          badgeEmoji: level.badgeEmoji,
          accent: def?.accent ?? "from-brand-400 to-brand-600",
          checkpointTarget: level.checkpointTarget,
          checkpointTotal: level.checkpointTotal,
          rewardXp: level.rewardXp,
        }}
        sessionId={session.id}
        question={question}
        initialCorrectCount={session.correctCount}
        initialTotal={session.questionIds.length}
        status={session.status as "active" | "passed" | "failed"}
        helps={helps}
        streak={profile.streak}
      />
    </AppShell>
  );
}

import Link from "next/link";
import { AppShell, type ShellUser } from "@/components/app-shell";
import { OwlMascot } from "@/components/owl-mascot";
import { Tilt3D } from "@/components/tilt-3d";
import { LEVEL_DEFINITIONS } from "@/lib/levels";
import { getProfile } from "@/server/data/profile";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    emoji: "🎯",
    title: "Play your daily questions",
    body: "A fresh set of brain teasers waits every day. You get 3 helps a day — 💡✂️⏭️ — shared across Hint, 50/50 and Skip.",
  },
  {
    emoji: "🚩",
    title: "Meet the checkpoint to unlock the next level",
    body: "Get the daily checkpoint right in one session and the next level opens up, with confetti!",
  },
  {
    emoji: "🔥",
    title: "Keep your streak and climb your school leaderboard",
    body: "Come back daily to grow your 🔥 streak and earn XP. Progress resets at your own midnight, so you always get a fair fresh start.",
  },
] as const;

const PERKS = [
  { emoji: "💡✂️⏭️", label: "3 helps a day", tone: "bg-mint/15 text-teal-800 dark:text-teal-200" },
  { emoji: "🌙", label: "Progress resets at your own midnight", tone: "bg-sunny/20 text-amber-900 dark:text-amber-200" },
  { emoji: "📶", label: "Works offline as an app", tone: "bg-grape/15 text-purple-800 dark:text-purple-200" },
] as const;

export default async function HomePage() {
  const profile = await getProfile();
  const user: ShellUser = profile
    ? {
        nickname: profile.nickname,
        avatarEmoji: profile.avatarEmoji,
        xp: profile.xp,
        streak: profile.streak,
        isAdmin: profile.role === "admin",
      }
    : null;

  return (
    <AppShell user={user}>
      {/* Hero */}
      <section className="card animate-pop-in p-5 text-center sm:p-8">
        <div className="flex justify-center">
          <Tilt3D max={12} className="w-[160px]">
            <OwlMascot mood="idle" size={150} />
          </Tilt3D>
        </div>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">BrainQuest</h1>
        <p className="mx-auto mt-2 max-w-md text-base font-semibold muted sm:text-lg">
          Daily brain teasers that sharpen your logic — from Curious Cub 🐣 to Grand Genius 👑.
        </p>

        {user ? (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span
                className="chip bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200"
                title="Daily streak"
              >
                🔥 {user.streak} day streak
              </span>
              <span
                className="chip bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200"
                title="Total XP"
              >
                ⭐ {user.xp} XP
              </span>
            </div>
            <Link href="/map" className="btn-primary focus-ring mt-5 w-full sm:w-auto">
              Continue playing
            </Link>
          </>
        ) : (
          <Link href="/signin" className="btn-primary focus-ring mt-5 w-full sm:w-auto">
            Start playing free
          </Link>
        )}
      </section>

      {/* Levels */}
      <section className="mt-8">
        <h2 className="text-2xl font-extrabold sm:text-3xl">Six levels, one brain</h2>
        <p className="mt-1 muted">Climb them one daily checkpoint at a time.</p>
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {LEVEL_DEFINITIONS.map((level) => (
            <li key={level.slug} className="card-soft flex items-start gap-3 p-4">
              <span
                className={"token-3d flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-2xl " + level.accent}
                aria-hidden
              >
                {level.badgeEmoji}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-extrabold">{level.title}</h3>
                  <span className="chip bg-black/5 text-[rgb(var(--ink))] dark:bg-white/10">
                    {level.checkpointTarget} of {level.checkpointTotal} to pass
                  </span>
                </div>
                <p className="mt-1 text-sm muted">{level.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section className="mt-8">
        <h2 className="text-2xl font-extrabold sm:text-3xl">How it works</h2>
        <ol className="mt-4 space-y-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="card-soft flex items-start gap-3 p-4">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-lg font-extrabold text-white shadow-pop"
                aria-hidden
              >
                {i + 1}
              </span>
              <div>
                <h3 className="font-extrabold">
                  <span className="mr-1" aria-hidden>
                    {step.emoji}
                  </span>
                  {step.title}
                </h3>
                <p className="mt-1 text-sm muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          {PERKS.map((perk) => (
            <span key={perk.label} className={"chip " + perk.tone}>
              <span aria-hidden>{perk.emoji}</span>
              {perk.label}
            </span>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-10 border-t border-black/5 pt-5 text-center text-sm muted dark:border-white/10">
        <p>Built for JSS1–SS3 students. Add to your home screen to play offline.</p>
        <p className="mt-2">
          <Link
            href="/help"
            className="focus-ring rounded font-bold text-brand-500 underline-offset-4 hover:underline"
          >
            How to play
          </Link>
        </p>
      </footer>
    </AppShell>
  );
}

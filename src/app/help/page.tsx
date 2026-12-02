import Link from "next/link";
import { AppShell, type ShellUser } from "@/components/app-shell";
import { OwlMascot } from "@/components/owl-mascot";
import { LEVEL_DEFINITIONS } from "@/lib/levels";
import { QUESTION_TYPE_LABELS } from "@/lib/types";
import { getProfile } from "@/server/data/profile";

export const dynamic = "force-dynamic";

const RULES = [
  {
    emoji: "🚩",
    title: "Each level is a daily checkpoint",
    body: "Get 8 of 10 correct in one session to pass the day's checkpoint for that level.",
  },
  {
    emoji: "🌙",
    title: "Missed it? Fresh start tomorrow",
    body: "No worries at all — progress resets at YOUR local midnight, not one global midnight, so everyone gets a fair shot.",
  },
  {
    emoji: "🎉",
    title: "Pass and unlock the next level",
    body: "Clear the checkpoint and the next level opens up, with confetti!",
  },
  {
    emoji: "🛠️",
    title: "3 helps a day",
    body: "Your helps are shared across 💡 Hint, ✂️ 50/50 and ⏭️ Skip. Use them wisely — they refill tomorrow.",
  },
  {
    emoji: "🏆",
    title: "Earn XP and keep your streak",
    body: "Every good answer earns XP and feeds your 🔥 daily streak. See how you stack up on your class and school leaderboard.",
  },
] as const;

const TIPS = [
  {
    emoji: "🧠",
    title: "Take your time",
    body: "There is no timer. Read the question twice and think it through before you tap.",
  },
  {
    emoji: "💡",
    title: "Use helps wisely",
    body: "You only get 3 a day. Save your Hint and 50/50 for the questions that really stump you.",
  },
  {
    emoji: "📲",
    title: "Add BrainQuest to your home screen",
    body: "Install it like an app so you can play even when your data is low.",
  },
] as const;

export default async function HelpPage() {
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
      {/* Intro */}
      <section className="card animate-pop-in flex items-start gap-4 p-5 sm:p-6">
        <OwlMascot mood="thinking" size={96} className="shrink-0" />
        <div>
          <h1 className="text-3xl font-extrabold">How to play</h1>
          <p className="mt-1 muted">Everything you need to climb from Curious Cub 🐣 to Grand Genius 👑.</p>
        </div>
      </section>

      {/* Rules */}
      <section className="mt-8">
        <h2 className="text-2xl font-extrabold sm:text-3xl">The rules</h2>
        <ul className="mt-4 space-y-3">
          {RULES.map((rule) => (
            <li key={rule.title} className="card-soft flex items-start gap-3 p-4">
              <span className="text-2xl" aria-hidden>
                {rule.emoji}
              </span>
              <div>
                <h3 className="font-extrabold">{rule.title}</h3>
                <p className="mt-1 text-sm muted">{rule.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Levels */}
      <section className="mt-8">
        <h2 className="text-2xl font-extrabold sm:text-3xl">The six levels</h2>
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {LEVEL_DEFINITIONS.map((level) => (
            <li key={level.slug} className="card-soft flex items-center gap-3 p-4">
              <span
                className={"flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-2xl shadow-pop " + level.accent}
                aria-hidden
              >
                {level.badgeEmoji}
              </span>
              <div className="min-w-0">
                <h3 className="font-extrabold">{level.title}</h3>
                <p className="text-sm muted">
                  {level.checkpointTarget} of {level.checkpointTotal} to pass
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Question types */}
      <section className="mt-8">
        <h2 className="text-2xl font-extrabold sm:text-3xl">Question types</h2>
        <p className="mt-1 muted">Every day mixes up the kinds of puzzles you will see.</p>
        <ul className="mt-4 space-y-3">
          {Object.values(QUESTION_TYPE_LABELS).map((type) => (
            <li key={type.label} className="card-soft flex items-center gap-3 p-4">
              <span className="text-2xl" aria-hidden>
                {type.emoji}
              </span>
              <div>
                <h3 className="font-extrabold">{type.label}</h3>
                <p className="text-sm muted">{type.blurb}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Tips */}
      <section className="mt-8">
        <h2 className="text-2xl font-extrabold sm:text-3xl">Tips for big brains</h2>
        <ul className="mt-4 space-y-3">
          {TIPS.map((tip) => (
            <li key={tip.title} className="card-soft flex items-start gap-3 p-4">
              <span className="text-2xl" aria-hidden>
                {tip.emoji}
              </span>
              <div>
                <h3 className="font-extrabold">{tip.title}</h3>
                <p className="mt-1 text-sm muted">{tip.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* CTA */}
      <section className="mt-8">
        <Link href={user ? "/map" : "/signin"} className="btn-primary focus-ring w-full">
          {user ? "Back to playing" : "Start playing free"}
        </Link>
      </section>
    </AppShell>
  );
}

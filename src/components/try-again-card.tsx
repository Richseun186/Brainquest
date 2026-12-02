import Link from "next/link";
import { OwlMascot } from "@/components/owl-mascot";

/**
 * The kind, no-pressure screen shown when the day's checkpoint was not met.
 * Progress simply resets to the start of the current level tomorrow — nothing
 * is lost, and the unlocked levels stay unlocked.
 */
export function TryAgainCard({
  levelTitle,
  correctCount,
  target,
  streak,
}: {
  levelTitle: string;
  correctCount: number;
  target: number;
  streak: number;
}) {
  return (
    <section className="card animate-pop-in mt-4 p-6 text-center">
      <div className="flex justify-center">
        <OwlMascot mood="sleep" size={128} />
      </div>
      <h2 className="mt-2 font-display text-2xl font-extrabold">Try again tomorrow 🌙</h2>
      <p className="mx-auto mt-2 max-w-md font-semibold muted">
        You got {correctCount} of {target} needed on <strong>{levelTitle}</strong> today. That&apos;s okay — every
        brain needs rest! Come back after your local midnight for a fresh set of questions.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <span className="chip bg-black/5 text-[rgb(var(--ink))] dark:bg-white/10">
          🎯 {target} to pass
        </span>
        <span className="chip bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200">
          🔥 Streak paused at {streak}
        </span>
      </div>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link href="/leaderboard" className="btn-ghost focus-ring">
          🏆 See the leaderboard
        </Link>
        <Link href="/map" className="btn-primary focus-ring">
          🗺️ Back to the map
        </Link>
      </div>
    </section>
  );
}

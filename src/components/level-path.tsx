"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { LEVEL_BY_SLUG } from "@/lib/levels";
import { cn } from "@/lib/utils";
import { Tilt3D } from "@/components/tilt-3d";
import type { LevelSummary } from "@/lib/types";

/**
 * The level map — a friendly, winding path of locked / current / unlocked
 * level nodes. Locked nodes are tappable but lead nowhere; the current level
 * pulses so the student always knows where to tap.
 */
export function LevelPath({ levels }: { levels: LevelSummary[] }) {
  return (
    <ol className="relative mt-4 space-y-5">
      {levels.map((level, i) => {
        const def = LEVEL_BY_SLUG[level.slug];
        const accent = def?.accent ?? "from-brand-400 to-brand-600";
        const locked = level.state === "locked";
        const isCurrent = level.state === "current";
        const done = level.passedToday;

        const align = i % 2 === 0 ? "sm:mr-auto sm:pr-10" : "sm:ml-auto sm:pl-10";

        const card = (
          <div
            className={cn(
              "card relative flex w-full max-w-sm items-center gap-4 p-4 transition-transform",
              !locked && "hover:-translate-y-0.5 active:translate-y-0",
              locked && "opacity-60 grayscale",
            )}
          >
            <span
              className={cn(
                "token-3d flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br text-3xl",
                accent,
              )}
              aria-hidden
            >
              {locked ? "🔒" : level.badgeEmoji}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-display text-lg font-extrabold leading-tight">{level.title}</h3>
                {done ? <span className="chip bg-mint/20 text-teal-800 dark:text-teal-200">✅ Passed</span> : null}
                {locked ? (
                  <span className="chip bg-black/10 text-[rgb(var(--ink))] dark:bg-white/10">Locked</span>
                ) : null}
              </div>
              <p className="mt-1 line-clamp-2 text-sm muted">
                {level.description ?? `${level.checkpointTarget} of ${level.checkpointTotal} to pass.`}
              </p>
              <p className="mt-1 text-xs font-bold muted">
                🎯 {level.checkpointTarget} of {level.checkpointTotal} correct to unlock the next level
              </p>
            </div>

            {isCurrent ? (
              <span className="chip bg-brand-500 text-white">Play</span>
            ) : null}
          </div>
        );

        return (
          <li key={level.id} className={cn("flex", align)}>
            {locked ? (
              <div
                className="w-full max-w-sm cursor-not-allowed"
                aria-disabled
                title="Unlock this level by passing the one before it"
              >
                {card}
              </div>
            ) : (
              <motion.div
                className="w-full max-w-sm"
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.3, delay: Math.min(i * 0.05, 0.3) }}
              >
                <Link
                  href={`/play/${level.slug}`}
                  className="focus-ring block rounded-4xl"
                  aria-label={`Play ${level.title}`}
                >
                  <Tilt3D max={6} className="w-full">
                    {card}
                  </Tilt3D>
                </Link>
              </motion.div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

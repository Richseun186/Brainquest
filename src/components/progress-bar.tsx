"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

type Tone = "brand" | "mint" | "sunny";

const TONES: Record<Tone, string> = {
  brand: "from-brand-400 to-brand-600 shadow-[0_0_12px_rgba(47,131,255,0.6)]",
  mint: "from-emerald-400 to-teal-500 shadow-[0_0_12px_rgba(16,185,129,0.55)]",
  sunny: "from-amber-400 to-orange-500 shadow-[0_0_12px_rgba(245,158,11,0.55)]",
};

/**
 * A slim, animated progress bar shared by the in-level header and the map's
 * overall-progress card. `value` is clamped to `max` so a score that overshoots
 * its target (e.g. 10 correct against a target of 8) never overflows the track.
 */
export function ProgressBar({
  value,
  max,
  tone = "brand",
  className,
  label,
}: {
  value: number;
  max: number;
  tone?: Tone;
  className?: string;
  label?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;

  return (
    <div
      className={cn("h-2.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10", className)}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
    >
      <motion.div
        className={cn("h-full rounded-full bg-gradient-to-r", TONES[tone])}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.4 }}
      />
    </div>
  );
}

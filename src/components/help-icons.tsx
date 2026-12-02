"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { HelpsRemaining } from "@/lib/types";

/**
 * The shared daily help pool (3 per day) rendered as glowing icons.
 * Each icon dims out as the pool is spent, so the student always knows what is
 * left without reading a number.
 */
export function HelpIcons({
  helps,
  className,
  size = "md",
}: {
  helps: HelpsRemaining;
  className?: string;
  size?: "sm" | "md";
}) {
  const glow = size === "sm" ? "h-7 w-7 text-sm" : "h-9 w-9 text-lg";

  return (
    <div className={cn("flex items-center gap-1.5", className)} aria-label={`${helps.total} of ${helps.max} helps left today`}>
      {Array.from({ length: helps.max }).map((_, i) => {
        const active = i < helps.total;
        return (
          <motion.span
            key={i}
            animate={active ? { scale: [1, 1.12, 1], opacity: 1 } : { scale: 1, opacity: 0.28 }}
            transition={active ? { duration: 2.4, repeat: Infinity, ease: "easeInOut", delay: i * 0.2 } : { duration: 0.2 }}
            className={cn(
              "flex items-center justify-center rounded-full",
              glow,
              active
                ? "bg-gradient-to-br from-amber-300 to-orange-500 text-white shadow-[0_0_14px_rgba(251,191,36,0.75)]"
                : "bg-black/10 text-[rgb(var(--ink))] dark:bg-white/10",
            )}
            aria-hidden
          >
            💡
          </motion.span>
        );
      })}
    </div>
  );
}

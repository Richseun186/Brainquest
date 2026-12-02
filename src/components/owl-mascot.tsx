"use client";

import { motion, type TargetAndTransition } from "framer-motion";
import { cn } from "@/lib/utils";

export type OwlMood = "idle" | "happy" | "sad" | "thinking" | "celebrate" | "sleep";

const MOOD_FACE: Record<OwlMood, { eyes: "open" | "closed" | "wink"; beak: "smile" | "flat" | "o" }> = {
  idle: { eyes: "open", beak: "flat" },
  happy: { eyes: "closed", beak: "smile" },
  sad: { eyes: "closed", beak: "flat" },
  thinking: { eyes: "open", beak: "o" },
  celebrate: { eyes: "closed", beak: "smile" },
  sleep: { eyes: "closed", beak: "flat" },
};

const MOOD_WRAP: Record<OwlMood, TargetAndTransition> = {
  idle: { y: [0, -6, 0] },
  happy: { rotate: [0, -4, 4, 0], scale: [1, 1.06, 1] },
  sad: { y: [0, 3, 0] },
  thinking: { rotate: [0, -3, 0, 3, 0] },
  celebrate: { y: [0, -14, 0], scale: [1, 1.12, 1] },
  sleep: { y: [0, -3, 0] },
};

/**
 * The BrainQuest owl mascot — pure inline SVG so it is instant to render on
 * low-end phones and reacts to what just happened in the game.
 */
export function OwlMascot({
  mood = "idle",
  size = 140,
  className,
}: {
  mood?: OwlMood;
  size?: number;
  className?: string;
}) {
  const face = MOOD_FACE[mood];
  const isSad = mood === "sad";

  return (
    <motion.div
      className={cn("pointer-events-none select-none", className)}
      style={{ filter: "drop-shadow(0 16px 14px rgba(9,17,38,0.22))" }}
      animate={MOOD_WRAP[mood]}
      transition={{ duration: mood === "celebrate" ? 0.6 : 2.2, repeat: Infinity, ease: "easeInOut" }}
      aria-hidden="true"
    >
      <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={`Owl mascot feeling ${mood}`}>
        <defs>
          <radialGradient id="owlGlow" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#8ec6ff" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#8ec6ff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="owlBody" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="62%" stopColor="#f2f7ff" />
            <stop offset="100%" stopColor="#d8e9ff" />
          </linearGradient>
          <linearGradient id="owlBelly" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4f9ff" />
            <stop offset="100%" stopColor="#dceaff" />
          </linearGradient>
        </defs>

        <circle cx="100" cy="96" r="86" fill="url(#owlGlow)" />

        {/* Ear tufts */}
        <path d="M52 52 L70 20 L86 46 Z" fill="#ffffff" stroke="#dbeafe" strokeWidth="2" />
        <path d="M148 52 L130 20 L114 46 Z" fill="#ffffff" stroke="#dbeafe" strokeWidth="2" />

        {/* Body */}
        <ellipse cx="100" cy="108" rx="66" ry="70" fill="url(#owlBody)" stroke="#dbeafe" strokeWidth="3" />
        {/* Belly */}
        <ellipse cx="100" cy="132" rx="42" ry="44" fill="url(#owlBelly)" />

        {/* Wings */}
        <ellipse cx="40" cy="112" rx="12" ry="30" fill="#e0f0ff" stroke="#dbeafe" strokeWidth="2" />
        <ellipse cx="160" cy="112" rx="12" ry="30" fill="#e0f0ff" stroke="#dbeafe" strokeWidth="2" />

        {/* Eyes */}
        {face.eyes === "open" ? (
          <>
            <circle cx="76" cy="92" r="24" fill="#ffc93c" />
            <circle cx="124" cy="92" r="24" fill="#ffc93c" />
            <motion.g animate={{ scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 4.5, repeat: Infinity, times: [0, 0.9, 0.94, 1] }} style={{ transformOrigin: "100px 92px" }}>
              <circle cx="76" cy="92" r="11" fill="#0f172a" />
              <circle cx="124" cy="92" r="11" fill="#0f172a" />
            </motion.g>
            <circle cx="80" cy="87" r="3.6" fill="#ffffff" />
            <circle cx="128" cy="87" r="3.6" fill="#ffffff" />
          </>
        ) : (
          <>
            <circle cx="76" cy="92" r="24" fill="#ffc93c" opacity="0.85" />
            <circle cx="124" cy="92" r="24" fill="#ffc93c" opacity="0.85" />
            {isSad ? (
              <>
                <path d="M62 84 q14 10 28 0" stroke="#0f172a" strokeWidth="4" fill="none" strokeLinecap="round" />
                <path d="M110 84 q14 10 28 0" stroke="#0f172a" strokeWidth="4" fill="none" strokeLinecap="round" />
              </>
            ) : (
              <>
                <path d="M62 94 q14 -12 28 0" stroke="#0f172a" strokeWidth="4" fill="none" strokeLinecap="round" />
                <path d="M110 94 q14 -12 28 0" stroke="#0f172a" strokeWidth="4" fill="none" strokeLinecap="round" />
              </>
            )}
          </>
        )}

        {/* Beak */}
        {face.beak === "smile" && <path d="M88 118 q12 -10 24 0 q-12 16 -24 0 Z" fill="#ff6b6b" />}
        {face.beak === "flat" && <path d="M90 118 h20 l-10 12 Z" fill="#ff6b6b" />}
        {face.beak === "o" && <ellipse cx="100" cy="122" rx="7" ry="9" fill="#ff6b6b" />}

        {/* Feet */}
        <path d="M78 176 l-8 10 M78 176 l8 10 M78 176 v-8" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" />
        <path d="M122 176 l-8 10 M122 176 l8 10 M122 176 v-8" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" />
      </svg>
    </motion.div>
  );
}

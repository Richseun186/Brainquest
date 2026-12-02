"use client";

import { useSound } from "@/components/sound-provider";

export function SoundToggle({ className }: { className?: string }) {
  const { muted, toggleMuted } = useSound();

  return (
    <button
      type="button"
      onClick={toggleMuted}
      aria-pressed={!muted}
      aria-label={muted ? "Turn sound on" : "Mute sound"}
      title={muted ? "Sound off" : "Sound on"}
      className={`focus-ring inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[rgb(var(--surface-2))] text-lg ring-1 ring-black/10 dark:ring-white/15 ${className ?? ""}`}
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}

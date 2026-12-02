"use client";

/**
 * Confetti helpers. `canvas-confetti` is imported lazily so it only loads when
 * a student actually earns a celebration (keeps the initial bundle small).
 */

const BRAND_COLORS = ["#2f83ff", "#8b5cf6", "#2dd4bf", "#ffc93c", "#ff6b6b", "#ffffff"];

export async function burstConfetti() {
  const { default: confetti } = await import("canvas-confetti");
  confetti({
    particleCount: 60,
    spread: 65,
    startVelocity: 42,
    origin: { y: 0.7 },
    colors: BRAND_COLORS,
    disableForReducedMotion: true,
  });
}

/** A bigger, longer celebration for unlocking a level. */
export async function levelUpConfetti() {
  const { default: confetti } = await import("canvas-confetti");
  const duration = 1800;
  const end = Date.now() + duration;

  const frame = () => {
    confetti({
      particleCount: 5,
      angle: 60,
      spread: 60,
      origin: { x: 0, y: 0.7 },
      colors: BRAND_COLORS,
      disableForReducedMotion: true,
    });
    confetti({
      particleCount: 5,
      angle: 120,
      spread: 60,
      origin: { x: 1, y: 0.7 },
      colors: BRAND_COLORS,
      disableForReducedMotion: true,
    });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  confetti({
    particleCount: 120,
    spread: 90,
    origin: { y: 0.6 },
    colors: BRAND_COLORS,
    disableForReducedMotion: true,
  });
  frame();
}

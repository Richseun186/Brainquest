"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light mode" : "Dark mode"}
      className={`focus-ring inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[rgb(var(--surface-2))] text-lg ring-1 ring-black/10 dark:ring-white/15 ${className ?? ""}`}
    >
      {mounted ? (isDark ? "☀️" : "🌙") : "🌙"}
    </button>
  );
}

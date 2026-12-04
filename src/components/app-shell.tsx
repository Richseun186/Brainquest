"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { SoundToggle } from "@/components/sound-toggle";

export type ShellUser = {
  nickname: string | null;
  avatarEmoji: string | null;
  xp: number;
  streak: number;
  isAdmin: boolean;
} | null;

const NAV = [
  { href: "/map", label: "Play", emoji: "🗺️" },
  { href: "/leaderboard", label: "Ranks", emoji: "🏆" },
  { href: "/help", label: "How to play", emoji: "❓" },
];

export function AppShell({
  user,
  children,
  hideNav = false,
}: {
  user: ShellUser;
  children: React.ReactNode;
  hideNav?: boolean;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col px-4 pb-24 pt-3 sm:pb-8">
      {/* Ambient 3D backdrop — a faint grid plus drifting, blurred light blobs. */}
      <div className="scene" aria-hidden>
        <div className="scene-grid" />
        <span
          className="blob bg-brand-400/40"
          style={{ width: 320, height: 320, top: -90, left: -70, animation: "aurora 22s ease-in-out infinite" }}
        />
        <span
          className="blob bg-grape/40"
          style={{ width: 280, height: 280, top: 140, right: -90, animation: "aurora 26s ease-in-out infinite reverse" }}
        />
        <span
          className="blob bg-sunny/40"
          style={{ width: 240, height: 240, bottom: -70, left: "34%", animation: "aurora 30s ease-in-out infinite" }}
        />
      </div>

      <header className="glass sticky top-2 z-30 mb-1 flex items-center justify-between gap-3 px-3 py-2">
        <Link href={user ? "/map" : "/"} className="focus-ring flex items-center gap-2 rounded-2xl">
          <span className="text-3xl" aria-hidden>
            🦉
          </span>
          <span className="font-display text-xl font-extrabold tracking-tight">BrainQuest</span>
        </Link>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <span className="chip hidden bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200 sm:inline-flex" title="Total XP">
                ⭐ {user.xp}
              </span>
              <span className="chip hidden bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200 sm:inline-flex" title="Daily streak">
                🔥 {user.streak}
              </span>
            </>
          ) : null}
          <SoundToggle />
          <ThemeToggle />
          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="focus-ring flex h-11 items-center gap-2 rounded-2xl bg-[rgb(var(--surface-2))] px-3 font-bold ring-1 ring-black/10 dark:ring-white/15"
              >
                <span aria-hidden>{user.avatarEmoji ?? "🦉"}</span>
                <span className="hidden max-w-[8rem] truncate sm:inline">{user.nickname ?? "Player"}</span>
              </button>
              {menuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 z-30 mt-2 w-48 overflow-hidden rounded-2xl bg-[rgb(var(--surface))] p-1 shadow-xl ring-1 ring-black/10 dark:ring-white/15"
                >
                  {user.isAdmin ? (
                    <>
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-xl px-3 py-3 font-bold hover:bg-[rgb(var(--surface-2))]"
                        role="menuitem"
                      >
                        🛠️ Admin
                      </Link>
                      <Link
                        href="/admin/users"
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-xl px-3 py-3 font-bold hover:bg-[rgb(var(--surface-2))]"
                        role="menuitem"
                      >
                        👥 Students
                      </Link>
                    </>
                  ) : null}
                  <Link
                    href="/onboarding"
                    onClick={() => setMenuOpen(false)}
                    className="block rounded-xl px-3 py-3 font-bold hover:bg-[rgb(var(--surface-2))]"
                    role="menuitem"
                  >
                    ⚙️ My profile
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setMenuOpen(false)}
                    className="block rounded-xl px-3 py-3 font-bold hover:bg-[rgb(var(--surface-2))]"
                    role="menuitem"
                  >
                    🔑 Password
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void signOut({ callbackUrl: "/" });
                    }}
                    className="block w-full rounded-xl px-3 py-3 text-left font-bold text-coral hover:bg-[rgb(var(--surface-2))]"
                    role="menuitem"
                  >
                    👋 Sign out
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <Link href="/signin" className="btn-primary !min-h-[44px] !py-2 !text-sm">
              Sign in
            </Link>
          )}
        </div>
      </header>

      <main className="mt-5 flex-1">{children}</main>

      {!hideNav && user ? (
        <nav className="fixed inset-x-0 bottom-0 z-20 px-3 pb-3 sm:hidden">
          <ul className="glass mx-auto flex max-w-2xl items-stretch justify-around rounded-3xl p-1">
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href} className="flex-1">
                  <Link
                    href={item.href}
                    className={cn(
                      "flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-bold transition-all",
                      active
                        ? "bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-elev-2"
                        : "muted",
                    )}
                  >
                    <span className={cn("text-xl transition-transform", active && "scale-110")} aria-hidden>
                      {item.emoji}
                    </span>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}

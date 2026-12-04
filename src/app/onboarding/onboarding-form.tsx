"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import { OwlMascot } from "@/components/owl-mascot";
import { useSound } from "@/components/sound-provider";
import { cn } from "@/lib/utils";
import { completeOnboarding } from "@/server/actions/profile";

const AVATARS = ["🦉", "🦁", "🐯", "🐼", "🦊", "🐧", "🐢", "🐬", "🦄", "🐝", "🚀", "🌟", "🎯", "⚡", "🌈", "🔥"];

export function OnboardingForm({
  initialNickname,
  initialAvatar,
  initialSchool,
  initialClass,
  needsCredentialSetup,
}: {
  initialNickname: string;
  initialAvatar: string;
  initialSchool: string;
  initialClass: string;
  needsCredentialSetup: boolean;
}) {
  const router = useRouter();
  const { play } = useSound();

  const [nickname, setNickname] = useState(initialNickname);
  const [avatar, setAvatar] = useState(initialAvatar);
  const [school, setSchool] = useState(initialSchool);
  const [className, setClassName] = useState(initialClass);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (needsCredentialSetup && password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setSaving(true);
    setError(null);
    play("click");

    let timezone: string | undefined;
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      timezone = undefined;
    }

    const res = await completeOnboarding({
      nickname,
      avatarEmoji: avatar,
      timezone,
      schoolName: school,
      className,
      ...(needsCredentialSetup ? { username, password } : {}),
    });

    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      play("wrong");
      return;
    }
    play("correct");
    router.push("/map");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="card p-5">
      <div className="flex flex-col items-center text-center">
        <OwlMascot mood="idle" size={120} />
        <h1 className="mt-1 font-display text-2xl font-extrabold">Set up your player</h1>
        <p className="mt-1 max-w-sm text-sm font-semibold muted">
          Pick a fun nickname — your real name stays private. We only show your nickname on the leaderboard.
        </p>
      </div>

      {needsCredentialSetup ? (
        <fieldset className="mt-5 space-y-3 rounded-2xl bg-[rgb(var(--surface-2))] p-4">
          <legend className="px-1 text-sm font-extrabold">Create your username and password</legend>
          <p className="text-xs muted">
            Your Google sign-in keeps your existing progress. Add these credentials to sign in without
            email. Forgotten passwords cannot be self-reset; contact the site administrator.
          </p>
          <label className="block">
            <span className="text-sm font-extrabold">Username</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              maxLength={20}
              pattern="[A-Za-z0-9_]+"
              autoComplete="username"
              placeholder="e.g. brainy_ada"
              className="focus-ring mt-1 w-full rounded-2xl bg-[rgb(var(--surface))] px-4 py-3 text-base font-bold ring-1 ring-black/10 dark:ring-white/15"
            />
            <span className="mt-1 block text-xs muted">3–20 letters, numbers, or underscores.</span>
          </label>
          <label className="block">
            <span className="text-sm font-extrabold">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              className="focus-ring mt-1 w-full rounded-2xl bg-[rgb(var(--surface))] px-4 py-3 text-base font-bold ring-1 ring-black/10 dark:ring-white/15"
            />
          </label>
          <label className="block">
            <span className="text-sm font-extrabold">Confirm password</span>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              className="focus-ring mt-1 w-full rounded-2xl bg-[rgb(var(--surface))] px-4 py-3 text-base font-bold ring-1 ring-black/10 dark:ring-white/15"
            />
          </label>
        </fieldset>
      ) : null}

      {/* Avatar picker */}
      <fieldset className="mt-5">
        <legend className="text-sm font-extrabold">Choose your avatar</legend>
        <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-8">
          {AVATARS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                setAvatar(emoji);
                play("click");
              }}
              aria-pressed={avatar === emoji}
              aria-label={`Avatar ${emoji}`}
              className={cn(
                "focus-ring flex h-10 items-center justify-center rounded-2xl text-xl transition",
                avatar === emoji
                  ? "bg-gradient-to-br from-brand-400 to-brand-600 ring-2 ring-brand-400"
                  : "bg-[rgb(var(--surface-2))] ring-1 ring-black/10 dark:ring-white/15",
              )}
            >
              {emoji}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Nickname */}
      <label className="mt-5 block">
        <span className="text-sm font-extrabold">Nickname</span>
        <input
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          required
          minLength={3}
          maxLength={20}
          placeholder="e.g. BrainyAda"
          autoComplete="nickname"
          className="focus-ring mt-1 w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-bold ring-1 ring-black/10 dark:ring-white/15"
        />
        <span className="mt-1 block text-xs muted">3–20 letters. Letters, numbers, spaces, - or _ only.</span>
      </label>

      {/* School + class (optional) */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-extrabold">School (optional)</span>
          <input
            value={school}
            onChange={(e) => setSchool(e.target.value)}
            maxLength={160}
            placeholder="e.g. Greenfield Secondary"
            className="focus-ring mt-1 w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-bold ring-1 ring-black/10 dark:ring-white/15"
          />
        </label>
        <label className="block">
          <span className="text-sm font-extrabold">Class (optional)</span>
          <input
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            maxLength={80}
            placeholder="e.g. JSS2 - Gold"
            className="focus-ring mt-1 w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-bold ring-1 ring-black/10 dark:ring-white/15"
          />
        </label>
      </div>
      <p className="mt-1 text-xs muted">Adding a school/class puts you on your school and class leaderboards.</p>

      {error ? (
        <motion.p
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 rounded-2xl bg-rose-100 p-3 text-center text-sm font-bold text-rose-900 dark:bg-rose-500/20 dark:text-rose-100"
        >
          {error}
        </motion.p>
      ) : null}

      <button type="submit" disabled={saving} className="btn-primary focus-ring mt-5 w-full">
        {saving ? "Saving…" : "Save and play 🎮"}
      </button>
    </form>
  );
}

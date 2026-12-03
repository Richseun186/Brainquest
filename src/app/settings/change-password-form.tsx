"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { changePassword } from "@/server/actions/profile";

const fieldClass =
  "focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-semibold ring-1 ring-black/10 placeholder:text-[rgb(var(--ink-soft))] dark:ring-white/15";

export function ChangePasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  if (!hasPassword) {
    return (
      <section className="card p-5">
        <h2 className="text-lg font-extrabold">No password on this account</h2>
        <p className="muted mt-2 text-sm">
          You signed in with Google, so there&apos;s no BrainQuest password yet. Set one from your{" "}
          <Link href="/onboarding" className="font-bold text-brand-500 underline-offset-4 hover:underline">
            profile page
          </Link>{" "}
          to sign in with a username too.
        </p>
      </section>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (newPassword !== confirmPassword) {
      setMessage({ kind: "err", text: "The new passwords do not match." });
      return;
    }
    setMessage(null);
    setBusy(true);
    try {
      const res = await changePassword({ currentPassword, newPassword });
      if (res.ok) {
        setMessage({ kind: "ok", text: "Your password has been updated." });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setMessage({ kind: "err", text: res.error });
      }
    } catch {
      setMessage({ kind: "err", text: "Something went wrong. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5">
      <h2 className="text-lg font-extrabold">Change your password</h2>
      <p className="muted mt-1 text-sm">
        You&apos;ll need your current password. Forgotten it? Ask an admin to reset it for you.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
        <div>
          <label htmlFor="current-password" className="mb-1 block text-sm font-bold">
            Current password
          </label>
          <input
            id="current-password"
            type="password"
            required
            maxLength={128}
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={fieldClass}
          />
        </div>

        <div>
          <label htmlFor="new-password" className="mb-1 block text-sm font-bold">
            New password
          </label>
          <input
            id="new-password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={fieldClass}
            placeholder="At least 8 characters"
          />
        </div>

        <div>
          <label htmlFor="confirm-new-password" className="mb-1 block text-sm font-bold">
            Confirm new password
          </label>
          <input
            id="confirm-new-password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={fieldClass}
          />
        </div>

        {message ? (
          <p
            role={message.kind === "err" ? "alert" : "status"}
            className={
              message.kind === "ok"
                ? "rounded-2xl bg-mint/15 px-4 py-3 text-sm font-bold text-emerald-700 dark:text-mint"
                : "rounded-2xl bg-coral/15 px-4 py-3 text-sm font-bold text-coral"
            }
          >
            {message.text}
          </p>
        ) : null}

        <button type="submit" disabled={busy} className="btn-primary focus-ring w-full">
          {busy ? "Saving…" : "Update password"}
        </button>
      </form>
    </section>
  );
}

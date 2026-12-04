"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { OwlMascot } from "@/components/owl-mascot";

const fieldClass =
  "focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-semibold ring-1 ring-black/10 placeholder:text-[rgb(var(--ink-soft))] dark:ring-white/15";

export default function ResetPasswordPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Read the link parameters from the URL directly; this avoids needing a
  // Suspense boundary that useSearchParams would otherwise require.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setUid(params.get("uid"));
    setToken(params.get("token"));
  }, []);

  const hasLink = Boolean(uid && token);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/account/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, token, password }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Couldn't reset your password. Please try again.");
        return;
      }
      setDone(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell user={null}>
      <section className="card mx-auto max-w-md p-6 text-center">
        <div className="flex justify-center">
          <OwlMascot mood="happy" size={110} />
        </div>
        <h1 className="mt-2 text-3xl font-extrabold">Choose a new password</h1>

        {done ? (
          <div className="mt-6 space-y-4">
            <p
              role="status"
              className="rounded-2xl bg-mint/15 px-4 py-3 text-sm font-bold text-emerald-700 dark:text-mint"
            >
              Your password has been updated. You can sign in with it now.
            </p>
            <Link href="/signin" className="btn-primary focus-ring block w-full">
              Go to sign in
            </Link>
          </div>
        ) : !hasLink ? (
          <div className="mt-6 space-y-4">
            <p className="rounded-2xl bg-coral/15 px-4 py-3 text-sm font-bold text-coral">
              This reset link is incomplete or invalid. Request a new one.
            </p>
            <Link href="/forgot-password" className="btn-primary focus-ring block w-full">
              Request a new link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-3 text-left">
            <label htmlFor="reset-password" className="block text-sm font-bold">
              New password
            </label>
            <input
              id="reset-password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={fieldClass}
            />

            <label htmlFor="reset-confirm" className="block text-sm font-bold">
              Confirm new password
            </label>
            <input
              id="reset-confirm"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={fieldClass}
            />

            {error ? (
              <p role="alert" className="rounded-2xl bg-coral/15 px-4 py-3 text-sm font-bold text-coral">
                {error}
              </p>
            ) : null}

            <button type="submit" disabled={busy} className="btn-primary focus-ring w-full">
              {busy ? "Saving…" : "Set new password"}
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-sm">
          <Link
            href="/signin"
            className="focus-ring rounded font-bold text-brand-500 underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>
        </p>
      </section>
    </AppShell>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { OwlMascot } from "@/components/owl-mascot";

const fieldClass =
  "focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-semibold ring-1 ring-black/10 placeholder:text-[rgb(var(--ink-soft))] dark:ring-white/15";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/account/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
    } catch {
      // Deliberately ignore: the response is always generic.
    } finally {
      setBusy(false);
      setDone(true);
    }
  }

  return (
    <AppShell user={null}>
      <section className="card mx-auto max-w-md p-6 text-center">
        <div className="flex justify-center">
          <OwlMascot mood="happy" size={110} />
        </div>
        <h1 className="mt-2 text-3xl font-extrabold">Forgot your password?</h1>
        <p className="mt-1 muted">
          Enter the email on your account and we&apos;ll send you a link to choose a new password.
        </p>

        {done ? (
          <div className="mt-6 space-y-4">
            <p
              role="status"
              className="rounded-2xl bg-mint/15 px-4 py-3 text-sm font-bold text-emerald-700 dark:text-mint"
            >
              If an account exists for that email, a reset link is on its way. Check your inbox (and
              spam), then open the link to set a new password.
            </p>
            <Link href="/signin" className="btn-primary focus-ring block w-full">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-3 text-left">
            <label htmlFor="reset-email" className="block text-sm font-bold">
              Email
            </label>
            <input
              id="reset-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={fieldClass}
            />
            <button type="submit" disabled={busy} className="btn-primary focus-ring w-full">
              {busy ? "Sending…" : "Send reset link"}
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

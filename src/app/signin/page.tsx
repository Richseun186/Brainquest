"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getProviders, signIn } from "next-auth/react";
import { AppShell } from "@/components/app-shell";
import { OwlMascot } from "@/components/owl-mascot";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState<"google" | "email" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only offer sign-in methods the server actually has configured, so an
  // email-only deployment never shows a dead "Continue with Google" button.
  const [providerIds, setProviderIds] = useState<string[] | null>(null);

  useEffect(() => {
    let active = true;
    getProviders()
      .then((list) => active && setProviderIds(list ? Object.keys(list) : []))
      .catch(() => active && setProviderIds([]));
    return () => {
      active = false;
    };
  }, []);

  const googleEnabled = providerIds?.includes("google") ?? false;
  // The email provider id depends on how the deployment sends mail: SMTP
  // (Nodemailer) or Resend. Prefer whichever the server actually configured.
  const emailProvider = providerIds?.includes("nodemailer")
    ? "nodemailer"
    : providerIds?.includes("resend")
      ? "resend"
      : null;

  function handleGoogle() {
    setError(null);
    setLoading("google");
    void signIn("google", { callbackUrl: "/map" });
  }

  async function handleEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim()) return;
    if (!emailProvider) {
      setError(
        "Email sign-in isn't configured on this deployment yet. In Vercel → Settings → Environment Variables, make sure EMAIL_SERVER_HOST, EMAIL_SERVER_USER and EMAIL_SERVER_PASSWORD are set AND enabled for this environment (Production/Preview), then redeploy.",
      );
      return;
    }
    setError(null);
    setLoading("email");
    try {
      const res = await signIn(emailProvider, { email, callbackUrl: "/map", redirect: false });
      if (res?.error) {
        // Auth.js v5 masks most server-side email failures as "Configuration"
        // (only a small allow-list of error codes reaches the client verbatim).
        // So "Configuration" here almost always means the magic-link email
        // couldn't be sent — wrong SMTP/Resend key, unverified sender address,
        // or the email provider rejected the message. Give an actionable hint.
        const hint =
          res.error === "Configuration" || res.error === "EmailSignin"
            ? " The email service couldn't send the link — check that your SMTP/Resend key is correct and the sender address (EMAIL_FROM) is verified with your provider."
            : "";
        setError(`We couldn't send the magic link (${res.error}).${hint}`);
        setLoading(null);
      } else {
        router.push("/signin/verify");
      }
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(null);
    }
  }

  return (
    <AppShell user={null}>
      <section className="card animate-pop-in mx-auto max-w-md p-6 text-center">
        <div className="flex justify-center">
          <OwlMascot mood="happy" size={120} />
        </div>
        <h1 className="mt-2 text-3xl font-extrabold">Welcome to BrainQuest</h1>
        <p className="mt-1 muted">Sign in to start playing and keep your streak alive.</p>

        <div className="mt-6 space-y-4 text-left">
          {googleEnabled ? (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading !== null}
                className="btn-ghost focus-ring w-full"
                aria-label="Continue with Google"
              >
                <span className="text-xl" aria-hidden>
                  🔵
                </span>
                {loading === "google" ? "Connecting…" : "Continue with Google"}
              </button>

              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-black/10 dark:bg-white/15" aria-hidden />
                <span className="chip muted">or</span>
                <span className="h-px flex-1 bg-black/10 dark:bg-white/15" aria-hidden />
              </div>
            </>
          ) : null}

          <form onSubmit={handleEmail} className="space-y-3" noValidate>
            <label htmlFor="signin-email" className="block text-sm font-bold">
              Your email
            </label>
            <input
              id="signin-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              aria-label="Your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-semibold ring-1 ring-black/10 placeholder:text-[rgb(var(--ink-soft))] dark:ring-white/15"
            />

            {error ? (
              <p
                role="alert"
                className="rounded-2xl bg-coral/15 px-4 py-3 text-sm font-bold text-coral"
              >
                {error}
              </p>
            ) : null}

            <button type="submit" disabled={loading !== null} className="btn-primary focus-ring w-full">
              {loading === "email" ? "Sending…" : "Email me a magic link"}
            </button>
          </form>

          <p className="text-xs muted">
            We only ask for a nickname. Your real name and email are never shown to other students.
          </p>
        </div>
      </section>

      <p className="mt-5 text-center text-sm">
        <Link
          href="/"
          className="focus-ring rounded font-bold text-brand-500 underline-offset-4 hover:underline"
        >
          Back home
        </Link>
      </p>
    </AppShell>
  );
}

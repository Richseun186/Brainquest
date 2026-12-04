"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getProviders, signIn } from "next-auth/react";
import { AppShell } from "@/components/app-shell";
import { OwlMascot } from "@/components/owl-mascot";

export default function SignInPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [magicEmail, setMagicEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [loading, setLoading] = useState<"google" | "credentials" | "email" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [magicSent, setMagicSent] = useState(false);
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
  const emailMagicEnabled = providerIds?.includes("email") ?? false;

  function handleGoogle() {
    setError(null);
    setLoading("google");
    void signIn("google", { callbackUrl: "/onboarding?claim=1" });
  }

  async function handleMagicLink(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!magicEmail.trim()) return;
    setError(null);
    setLoading("email");
    try {
      const res = await signIn("email", {
        email: magicEmail.trim().toLowerCase(),
        callbackUrl: "/onboarding?claim=1",
        redirect: false,
      });
      if (res?.ok) {
        setMagicSent(true);
      } else {
        setError("Couldn't send the sign-in link. Please try again.");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(null);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (mode === "register" && password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setError(null);
    setLoading("credentials");
    try {
      if (mode === "register") {
        const response = await fetch("/api/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password, email: email.trim() || undefined }),
        });
        const result = (await response.json()) as { error?: string };
        if (!response.ok) {
          setError(result.error ?? "Couldn't create your account. Please try again.");
          setLoading(null);
          return;
        }
      }

      const res = await signIn("credentials", {
        username,
        password,
        callbackUrl: mode === "register" ? "/onboarding" : "/map",
        redirect: false,
      });
      if (res?.error) {
        setError(
          mode === "register"
            ? "Your account was created, but sign-in failed. Please sign in with your new credentials."
            : "Username or password is incorrect.",
        );
        setMode("signin");
        setLoading(null);
        return;
      }
      router.push(mode === "register" ? "/onboarding" : "/map");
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
        <p className="mt-1 muted">
          {mode === "register" ? "Create an account to start your quest." : "Sign in to keep your streak alive."}
        </p>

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

          {emailMagicEnabled ? (
            <form onSubmit={handleMagicLink} className="space-y-3">
              <label htmlFor="magic-email" className="block text-sm font-bold">
                Sign in with a magic link
              </label>
              <p className="muted -mt-2 text-xs">
                No password needed — we&apos;ll email you a one-click sign-in link.
              </p>
              <input
                id="magic-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={magicEmail}
                onChange={(e) => setMagicEmail(e.target.value)}
                className="focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-semibold ring-1 ring-black/10 placeholder:text-[rgb(var(--ink-soft))] dark:ring-white/15"
              />
              <button
                type="submit"
                disabled={loading !== null}
                className="btn-ghost focus-ring w-full"
                aria-label="Email me a sign-in link"
              >
                <span className="text-xl" aria-hidden>
                  ✉️
                </span>
                {loading === "email" ? "Sending link…" : "Email me a sign-in link"}
              </button>
              {magicSent ? (
                <p
                  role="status"
                  className="rounded-2xl bg-mint/15 px-4 py-3 text-sm font-bold text-emerald-700 dark:text-mint"
                >
                  If an account exists for that email, a sign-in link is on its way. Check your inbox
                  (and spam).
                </p>
              ) : null}
              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-black/10 dark:bg-white/15" aria-hidden />
                <span className="chip muted">or</span>
                <span className="h-px flex-1 bg-black/10 dark:bg-white/15" aria-hidden />
              </div>
            </form>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-3">
            <label htmlFor="signin-username" className="block text-sm font-bold">
              Username
            </label>
            <input
              id="signin-username"
              name="username"
              type="text"
              required
              minLength={3}
              maxLength={20}
              pattern="[A-Za-z0-9_]+"
              autoComplete="username"
              placeholder="e.g. brainy_ada"
              aria-label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-semibold ring-1 ring-black/10 placeholder:text-[rgb(var(--ink-soft))] dark:ring-white/15"
            />

            {mode === "register" ? (
              <>
                <label htmlFor="signup-email" className="block text-sm font-bold">
                  Email <span className="muted font-normal">(optional)</span>
                </label>
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  maxLength={200}
                  autoComplete="email"
                  placeholder="you@example.com — for password recovery"
                  aria-label="Email (optional)"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-semibold ring-1 ring-black/10 placeholder:text-[rgb(var(--ink-soft))] dark:ring-white/15"
                />
              </>
            ) : null}

            <label htmlFor="signin-password" className="block text-sm font-bold">
              Password
            </label>
            <input
              id="signin-password"
              name="password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              aria-label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-semibold ring-1 ring-black/10 placeholder:text-[rgb(var(--ink-soft))] dark:ring-white/15"
            />

            {mode === "register" ? (
              <>
                <label htmlFor="confirm-password" className="block text-sm font-bold">
                  Confirm password
                </label>
                <input
                  id="confirm-password"
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  aria-label="Confirm password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-4 py-3 text-base font-semibold ring-1 ring-black/10 placeholder:text-[rgb(var(--ink-soft))] dark:ring-white/15"
                />
              </>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="rounded-2xl bg-coral/15 px-4 py-3 text-sm font-bold text-coral"
              >
                {error}
              </p>
            ) : null}

            {mode === "signin" ? (
              <p className="text-right text-sm">
                <Link
                  href="/forgot-password"
                  className="font-bold text-brand-500 underline-offset-4 hover:underline"
                >
                  Forgot password?
                </Link>
              </p>
            ) : null}

            <button type="submit" disabled={loading !== null} className="btn-primary focus-ring w-full">
              {loading === "credentials"
                ? mode === "register"
                  ? "Creating account…"
                  : "Signing in…"
                : mode === "register"
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          <p className="text-center text-sm">
            {mode === "register" ? "Already have an account?" : "New to BrainQuest?"}{" "}
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode(mode === "register" ? "signin" : "register");
              }}
              className="font-bold text-brand-500 underline-offset-4 hover:underline"
            >
              {mode === "register" ? "Sign in" : "Create an account"}
            </button>
          </p>
          <p className="text-center text-xs muted">
            Adding an email is optional but lets you reset a forgotten password yourself. You can
            also ask an admin to reset it for you.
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

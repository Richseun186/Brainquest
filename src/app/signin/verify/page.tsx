"use client";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";

export default function VerifyPage() {
  return (
    <AppShell user={null}>
      <section className="card animate-pop-in mx-auto max-w-md p-6 text-center">
        <div className="text-6xl" aria-hidden>
          ✉️
        </div>
        <h1 className="mt-3 text-3xl font-extrabold">Check your inbox</h1>
        <p className="mt-2 muted">We sent you a magic link. Tap it on this device to sign in.</p>

        <Link href="/signin" className="btn-ghost focus-ring mt-6 w-full">
          Back to sign in
        </Link>

        <p className="mt-4 text-xs muted">Not seeing it? Check spam, or try again.</p>
      </section>
    </AppShell>
  );
}

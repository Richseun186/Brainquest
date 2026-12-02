import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { OwlMascot } from "@/components/owl-mascot";

export default function AuthErrorPage() {
  return (
    <AppShell user={null}>
      <section className="card mx-auto max-w-md p-6 text-center">
        <div className="flex justify-center">
          <OwlMascot mood="sad" size={120} />
        </div>
        <h1 className="mt-2 text-3xl font-extrabold">We couldn&apos;t sign you in</h1>
        <p className="mt-2 muted">
          The magic link may have expired or already been used. No worries — let&apos;s try again.
        </p>
        <Link href="/signin" className="btn-primary focus-ring mt-6 w-full">
          Back to sign in
        </Link>
      </section>
    </AppShell>
  );
}

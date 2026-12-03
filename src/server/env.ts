/**
 * Environment access.
 *
 * Everything is read lazily so that `next build` succeeds even before the
 * Supabase/Upstash integrations are wired up. Missing variables only throw
 * when a code path actually needs them at request time.
 */

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.length === 0) {
    throw new Error(
      `Missing required environment variable "${name}". Add it to .env.local (dev) or Netlify environment variables (prod).`,
    );
  }
  return value;
}

export function optionalEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.length > 0 ? value : undefined;
}

export function envFlag(name: string): boolean {
  const v = process.env[name]?.toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

export const isProduction = process.env.NODE_ENV === "production";

/** Emails allowed to reach /admin. Falls back to "no admins" so it is deny-by-default. */
export function adminEmails(): string[] {
  return (optionalEnv("ADMIN_EMAILS") ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return adminEmails().includes(email.toLowerCase());
}

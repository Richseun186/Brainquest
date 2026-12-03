import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import Nodemailer from "next-auth/providers/nodemailer";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { createTransport } from "nodemailer";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import * as schema from "@/server/db/schema";
import { DEFAULT_TIMEZONE } from "@/lib/day";
import { isAdminEmail, optionalEnv } from "@/server/env";

/* -------------------------------------------------------------------------- */
/*  Providers — only enabled when their credentials are present, so the app   */
/*  still builds and runs (guest exploration of the sign-in page) without them.*/
/* -------------------------------------------------------------------------- */

const providers: NextAuthConfig["providers"] = [];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

if (process.env.AUTH_RESEND_KEY) {
  providers.push(
    Resend({
      apiKey: process.env.AUTH_RESEND_KEY,
      from: optionalEnv("EMAIL_FROM") ?? "BrainQuest <onboarding@resend.dev>",
    }),
  );
}

/**
 * Errors that are typically transient on Vercel's serverless runtime: DNS
 * hiccups (getaddrinfo EBUSY/EDNS), connection resets, and timeouts. Sending
 * the magic link is retried a few times with exponential backoff so these
 * don't surface as "Configuration" failures to the user.
 */
const TRANSIENT_SMTP_CODES = new Set([
  "EDNS",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ESOCKET",
  "EPIPE",
]);
const isTransientSmtpError = (e: unknown): boolean => {
  const code = (e as { code?: string })?.code;
  if (code && TRANSIENT_SMTP_CODES.has(code)) return true;
  const msg = String((e as Error)?.message ?? "");
  return /EBUSY|EAI_AGAIN|getaddrinfo/i.test(msg);
};

/** Retries `fn` up to `maxAttempts` times with exponential backoff (1s, 2s, 4s…). */
async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientSmtpError(err) || attempt === maxAttempts) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}

/** Subject + plain-text + HTML bodies for the magic-link sign-in email. */
function magicLinkEmail(url: string) {
  return {
    subject: "Sign in to BrainQuest",
    text: `Sign in to BrainQuest\n\n${url}\n\nThis link expires in 24 hours. If you didn't request this, you can safely ignore this email.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px;">
  <h2 style="margin:0 0 8px;">Sign in to BrainQuest</h2>
  <p style="color:#555;margin:0 0 20px;">Click the button below to sign in. This link expires in 24 hours.</p>
  <a href="${url}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;">Sign in</a>
  <p style="color:#999;font-size:13px;margin-top:24px;">If you didn't request this, you can safely ignore this email.</p>
</div>`,
  };
}

/**
 * Generic SMTP — including Gmail SMTP with a Google App Password.
 *
 * Works on Vercel: only port 25 is blocked there, while 465 (implicit TLS) and
 * 587 (STARTTLS) are open. Port 465 is preferred — a single TLS handshake, no
 * STARTTLS upgrade round-trips.
 *
 * A pooled transporter is created once and reused across warm invocations.
 * `getaddrinfo EBUSY` on Vercel is a DNS/threadpool failure, so avoiding a
 * fresh DNS lookup + TCP/TLS handshake on every send removes the main source of
 * flakiness. Also set `UV_THREADPOOL_SIZE=8` (Vercel env var) to give libuv's
 * DNS threadpool more headroom.
 */
if (
  process.env.EMAIL_SERVER_HOST &&
  process.env.EMAIL_SERVER_USER &&
  process.env.EMAIL_SERVER_PASSWORD
) {
  const host = process.env.EMAIL_SERVER_HOST;
  const port = Number(process.env.EMAIL_SERVER_PORT ?? 465);
  const secure = port === 465;
  const from = optionalEnv("EMAIL_FROM") ?? `BrainQuest <${process.env.EMAIL_SERVER_USER}>`;
  const auth = {
    user: process.env.EMAIL_SERVER_USER,
    pass: process.env.EMAIL_SERVER_PASSWORD,
  };
  // Pooled + reused: one DNS lookup and one TLS handshake serve many sends.
  const transport = createTransport({
    host,
    port,
    secure,
    requireTLS: !secure, // STARTTLS on 587; implicit TLS on 465.
    auth,
    pool: true,
    maxConnections: 1,
    maxMessages: 100,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  providers.push(
    Nodemailer({
      server: { host, port, secure, requireTLS: !secure, auth },
      from,
      async sendVerificationRequest({ identifier: email, url }) {
        await withRetry(() => transport.sendMail({ to: email, from, ...magicLinkEmail(url) }));
      },
    }),
  );
}

/* -------------------------------------------------------------------------- */
/*  Auth.js configuration                                                     */
/* -------------------------------------------------------------------------- */

/** Extra claims we stash on the JWT. Kept local to avoid module-augmentation ordering issues. */
type AppJwt = {
  uid?: string;
  email?: string | null;
  nickname?: string | null;
  timezone?: string;
  role?: string;
  avatarEmoji?: string | null;
  onboarded?: boolean;
};

export const authConfig: NextAuthConfig = {
  adapter: DrizzleAdapter(db, {
    usersTable: schema.users,
    accountsTable: schema.accounts,
    sessionsTable: schema.authSessions,
    verificationTokensTable: schema.authVerificationTokens,
  }),
  // JWT sessions keep every request fast on low-end phones; the DB still stores
  // the user + linked accounts.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 90 },
  providers,
  trustHost: true,
  pages: {
    signIn: "/signin",
    verifyRequest: "/signin/verify",
    error: "/signin/error",
  },
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      const t = token as AppJwt;
      if (user) {
        t.uid = user.id;
        t.email = user.email ?? t.email;
      }
      if (trigger === "update" && session) {
        const patch = session as {
          nickname?: string | null;
          timezone?: string;
          avatarEmoji?: string | null;
        };
        if (patch.nickname !== undefined) t.nickname = patch.nickname;
        if (patch.timezone) t.timezone = patch.timezone;
        if (patch.avatarEmoji !== undefined) t.avatarEmoji = patch.avatarEmoji;
        t.onboarded = Boolean(patch.nickname);
      }
      return token;
    },
    async session({ session, token }) {
      const t = token as AppJwt;
      if (t.uid) session.user.id = t.uid;
      session.user.nickname = t.nickname ?? null;
      session.user.timezone = t.timezone ?? DEFAULT_TIMEZONE;
      session.user.role = t.role ?? "student";
      session.user.avatarEmoji = t.avatarEmoji ?? "🦉";
      session.user.needsOnboarding = !t.onboarded && !(t.nickname ?? "").length;
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      if (!user.id) return;
      const suffix = Math.floor(1000 + Math.random() * 9000);
      const nickname = user.name?.split(" ")[0] || `Player${suffix}`;
      await db
        .update(schema.users)
        .set({
          nickname,
          avatarEmoji: "🦉",
          timezone: DEFAULT_TIMEZONE,
          role: isAdminEmail(user.email) ? "admin" : "student",
          updatedAt: new Date(),
        })
        .where(eq(schema.users.id, user.id));
    },
    async signIn({ user }) {
      if (!user.id) return;
      // Promote/demote based on the ADMIN_EMAILS allow-list on every sign-in.
      await db
        .update(schema.users)
        .set({ role: isAdminEmail(user.email) ? "admin" : "student", updatedAt: new Date() })
        .where(eq(schema.users.id, user.id));
    },
  },
};

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth(authConfig);

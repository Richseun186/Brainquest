import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import Nodemailer from "next-auth/providers/nodemailer";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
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

// Generic SMTP (e.g. Brevo's free relay at smtp-relay.brevo.com) — works without
// owning a domain, as long as the sender address is verified with the provider.
if (process.env.EMAIL_SERVER_HOST && process.env.EMAIL_SERVER_USER && process.env.EMAIL_SERVER_PASSWORD) {
  const port = Number(process.env.EMAIL_SERVER_PORT ?? 587);
  providers.push(
    Nodemailer({
      server: {
        host: process.env.EMAIL_SERVER_HOST,
        port,
        secure: port === 465,
        // Brevo (and most modern relays) on port 587 expect STARTTLS. Force it
        // so the connection is never downgraded to plaintext, which some relays
        // reject even after successful auth.
        requireTLS: port !== 465,
        auth: {
          user: process.env.EMAIL_SERVER_USER,
          pass: process.env.EMAIL_SERVER_PASSWORD,
        },
      },
      from: optionalEnv("EMAIL_FROM") ?? `BrainQuest <${process.env.EMAIL_SERVER_USER}>`,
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

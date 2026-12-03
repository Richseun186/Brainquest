import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import * as schema from "@/server/db/schema";
import { DEFAULT_TIMEZONE } from "@/lib/day";
import { checkAuthRateLimit, requestIp } from "@/server/auth-limits";
import { hashPassword, verifyPassword } from "@/server/password";
import { isAdminEmail } from "@/server/env";

/* -------------------------------------------------------------------------- */
/*  Username/password is always available; Google is enabled when configured. */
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

let dummyPasswordHash: Promise<string> | undefined;
providers.push(
  Credentials({
    credentials: {
      username: { label: "Username", type: "text" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials, request) {
      const username = String(credentials?.username ?? "").trim().toLowerCase();
      const password = String(credentials?.password ?? "");
      if (!/^[a-z0-9_]{3,20}$/.test(username) || password.length > 128) return null;

      const ip = requestIp(request);
      const [ipAllowed, usernameAllowed] = await Promise.all([
        checkAuthRateLimit("login-ip", ip, 30, 60),
        checkAuthRateLimit("login-username", username, 10, 60),
      ]);
      if (!ipAllowed || !usernameAllowed) return null;

      const [user] = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.username, username))
        .limit(1);
      const storedHash =
        user?.passwordHash ??
        (dummyPasswordHash ??= hashPassword(randomBytes(32).toString("base64url")));
      const passwordMatches = await verifyPassword(password, await storedHash);
      if (!user || !user.passwordHash || !passwordMatches) return null;

      return {
        id: user.id,
        name: user.name ?? user.username,
        email: user.email,
        image: user.image,
        nickname: user.nickname,
        timezone: user.timezone,
        role: user.role,
        avatarEmoji: user.avatarEmoji,
      };
    },
  }),
);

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
    error: "/signin/error",
  },
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      const t = token as AppJwt;
      if (user?.id) {
        t.uid = user.id;
        t.email = user.email ?? t.email;
        const [profile] = await db
          .select({
            nickname: schema.users.nickname,
            timezone: schema.users.timezone,
            role: schema.users.role,
            avatarEmoji: schema.users.avatarEmoji,
          })
          .from(schema.users)
          .where(eq(schema.users.id, user.id))
          .limit(1);
        if (profile) {
          t.nickname = profile.nickname;
          t.timezone = profile.timezone;
          t.role = profile.role;
          t.avatarEmoji = profile.avatarEmoji;
          t.onboarded = Boolean(profile.nickname);
        }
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
    async signIn({ user, account }) {
      if (!user.id || account?.provider !== "google" || !user.email) return;
      // Promote/demote based on the ADMIN_EMAILS allow-list on every sign-in.
      await db
        .update(schema.users)
        .set({ role: isAdminEmail(user.email) ? "admin" : "student", updatedAt: new Date() })
        .where(eq(schema.users.id, user.id));
    },
  },
};

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth(authConfig);

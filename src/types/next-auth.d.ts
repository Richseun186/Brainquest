import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      nickname: string | null;
      timezone: string;
      role: string;
      avatarEmoji: string | null;
      needsOnboarding: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    nickname?: string | null;
    timezone?: string | null;
    role?: string | null;
    avatarEmoji?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    uid?: string;
    nickname?: string | null;
    timezone?: string;
    role?: string;
    avatarEmoji?: string | null;
    onboarded?: boolean;
  }
}

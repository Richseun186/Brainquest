import { eq, getTableColumns } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/server/db";
import { users, type User } from "@/server/db/schema";
import { DEFAULT_TIMEZONE, isValidTimeZone } from "@/lib/day";

const profileColumns = (({ passwordHash: _passwordHash, ...columns }) => columns)(
  getTableColumns(users),
);

/** The Auth.js session user, or null when signed out. */
export async function getSessionUser() {
  const session = await auth();
  return session?.user ?? null;
}

/** The user's profile and progress, excluding password hashes. */
export async function getProfile(): Promise<Omit<User, "passwordHash"> | null> {
  const sessionUser = await getSessionUser();
  if (!sessionUser?.id) return null;
  const [row] = await db
    .select(profileColumns)
    .from(users)
    .where(eq(users.id, sessionUser.id))
    .limit(1);
  return row ?? null;
}

/** The user's IANA timezone, falling back to Africa/Lagos. */
export function timezoneOf(profile: Pick<User, "timezone"> | null | undefined): string {
  return isValidTimeZone(profile?.timezone) ? (profile!.timezone as string) : DEFAULT_TIMEZONE;
}

export async function updateProfile(
  userId: string,
  patch: Partial<Pick<User, "nickname" | "avatarEmoji" | "timezone" | "schoolId" | "classId">>,
) {
  await db
    .update(users)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

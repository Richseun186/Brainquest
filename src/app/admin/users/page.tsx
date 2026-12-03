import { desc } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell, type ShellUser } from "@/components/app-shell";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { getProfile } from "@/server/data/profile";
import { AdminUsersClient, type AdminUserRow } from "./admin-users-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · Students" };

export default async function AdminUsersPage() {
  const profile = await getProfile();
  if (!profile || profile.role !== "admin") redirect("/map");

  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      nickname: users.nickname,
      role: users.role,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(300);

  const list: AdminUserRow[] = rows.map((row) => ({
    id: row.id,
    username: row.username,
    nickname: row.nickname,
    role: row.role,
    hasPassword: Boolean(row.passwordHash),
  }));

  const user: ShellUser = {
    nickname: profile.nickname,
    avatarEmoji: profile.avatarEmoji,
    xp: profile.xp,
    streak: profile.streak,
    isAdmin: true,
  };

  return (
    <AppShell user={user}>
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">Admin · Students</h1>
          <p className="muted mt-1 text-sm">
            Reset a forgotten password. Username/password accounts have no email, so this is the
            recovery path.
          </p>
        </div>
        <Link
          href="/admin"
          className="focus-ring rounded font-bold text-brand-500 underline-offset-4 hover:underline"
        >
          ← Question bank
        </Link>
      </header>

      <div className="mt-5">
        <AdminUsersClient users={list} />
      </div>
    </AppShell>
  );
}

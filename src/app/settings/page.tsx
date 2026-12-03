import { redirect } from "next/navigation";
import { AppShell, type ShellUser } from "@/components/app-shell";
import { getProfile } from "@/server/data/profile";
import { ChangePasswordForm } from "./change-password-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Password & security" };

export default async function SettingsPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/settings");

  const user: ShellUser = {
    nickname: profile.nickname,
    avatarEmoji: profile.avatarEmoji,
    xp: profile.xp,
    streak: profile.streak,
    isAdmin: profile.role === "admin",
  };

  return (
    <AppShell user={user}>
      <header>
        <h1 className="text-2xl font-extrabold">Password &amp; security</h1>
        <p className="muted mt-1 text-sm">
          Keep your account safe — change your password whenever you like.
        </p>
      </header>

      <div className="mt-5">
        <ChangePasswordForm hasPassword={Boolean(profile.username)} />
      </div>
    </AppShell>
  );
}

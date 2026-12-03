import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { AppShell, type ShellUser } from "@/components/app-shell";
import { getProfile } from "@/server/data/profile";
import { db } from "@/server/db";
import { classes, schools } from "@/server/db/schema";
import { OnboardingForm } from "./onboarding-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ claim?: string }>;
}) {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/onboarding");
  const params = await searchParams;
  if (params.claim === "1" && profile.username) redirect("/map");

  const [schoolRow] = profile.schoolId
    ? await db.select({ name: schools.name }).from(schools).where(eq(schools.id, profile.schoolId)).limit(1)
    : [];
  const [classRow] = profile.classId
    ? await db.select({ name: classes.name }).from(classes).where(eq(classes.id, profile.classId)).limit(1)
    : [];

  const user: ShellUser = {
    nickname: profile.nickname,
    avatarEmoji: profile.avatarEmoji,
    xp: profile.xp,
    streak: profile.streak,
    isAdmin: profile.role === "admin",
  };

  return (
    <AppShell user={user}>
      <OnboardingForm
        initialNickname={profile.nickname ?? ""}
        initialAvatar={profile.avatarEmoji ?? "🦉"}
        initialSchool={schoolRow?.name ?? ""}
        initialClass={classRow?.name ?? ""}
        needsCredentialSetup={!profile.username}
      />
    </AppShell>
  );
}

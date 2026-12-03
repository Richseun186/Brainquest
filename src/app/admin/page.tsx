import { count, desc } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell, type ShellUser } from "@/components/app-shell";
import { db } from "@/server/db";
import { questions } from "@/server/db/schema";
import { getProfile } from "@/server/data/profile";
import { getAllLevels } from "@/server/game";
import { AdminClient, type AdminLevel, type AdminQuestion } from "./admin-client";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const profile = await getProfile();
  if (!profile || profile.role !== "admin") redirect("/map");

  const levels = await getAllLevels();
  const rows = await db.select().from(questions).orderBy(desc(questions.createdAt)).limit(100);

  const slugByLevelId = new Map(levels.map((level) => [level.id, level.slug]));

  const initialQuestions: AdminQuestion[] = rows.map((row) => ({
    id: row.id,
    levelId: row.levelId,
    levelSlug: slugByLevelId.get(row.levelId) ?? "",
    type: row.type,
    difficulty: row.difficulty,
    prompt: row.prompt,
    hint: row.hint,
    imageUrl: row.imageUrl,
    imageUrls: row.imageUrls,
    options: row.options,
    answer: row.answer,
    explanation: row.explanation,
    active: row.active,
    source: row.source,
    status: row.status,
    dayKey: row.dayKey,
  }));

  const levelDTOs: AdminLevel[] = levels.map((level) => ({
    id: level.id,
    slug: level.slug,
    order: level.order,
    title: level.title,
    badgeEmoji: level.badgeEmoji,
  }));

  // Accurate per-level totals (the list above is capped at the 100 most recent).
  const grouped = await db
    .select({ levelId: questions.levelId, total: count() })
    .from(questions)
    .groupBy(questions.levelId);

  const countBySlug: Record<string, number> = {};
  for (const level of levels) countBySlug[level.slug] = 0;
  let totalQuestions = 0;
  for (const row of grouped) {
    totalQuestions += Number(row.total);
    const slug = slugByLevelId.get(row.levelId);
    if (slug) countBySlug[slug] = (countBySlug[slug] ?? 0) + Number(row.total);
  }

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
          <h1 className="text-2xl font-extrabold">Admin · Question bank</h1>
          <p className="muted mt-1 text-sm">
            Create, edit and curate the brain teasers students see each day.
          </p>
        </div>
        <Link
          href="/admin/users"
          className="focus-ring rounded font-bold text-brand-500 underline-offset-4 hover:underline"
        >
          👥 Students &amp; passwords →
        </Link>
      </header>

      <div className="mt-4 flex flex-wrap gap-2">
        <span className="chip bg-brand-400/15 text-brand-600">Total {totalQuestions}</span>
        {levels.map((level) => (
          <span
            key={level.id}
            className="chip bg-[rgb(var(--surface-2))] ring-1 ring-black/5 dark:ring-white/10"
          >
            {level.badgeEmoji} {level.slug.toUpperCase()}{" "}
            <span className="muted">{countBySlug[level.slug] ?? 0}</span>
          </span>
        ))}
      </div>

      <div className="mt-5">
        <AdminClient levels={levelDTOs} initialQuestions={initialQuestions} />
      </div>
    </AppShell>
  );
}

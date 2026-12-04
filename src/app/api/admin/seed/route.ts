import { NextResponse, type NextRequest } from "next/server";
import { count } from "drizzle-orm";
import { db } from "@/server/db";
import { levels, questions } from "@/server/db/schema";
import { LEVEL_DEFINITIONS } from "@/lib/levels";
import { SEED_QUESTIONS } from "@/server/db/seed-data/questions";
import { isCronAuthorized } from "@/server/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Idempotently seeds the six levels and their curated question bank. Run from
 * a browser (mobile-friendly) the first time after deploying, or after editing
 * the content bank:
 *
 *   https://<your-domain>/api/admin/seed?secret=$CRON_SECRET
 *
 * Levels upsert on `slug`; questions upsert on `slug` — safe to re-run.
 * Illustrations are NOT generated here (that needs an image provider); text
 * questions work without them and the 4-pics questions fall back to their
 * prompt image.
 */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized. Add ?secret=$CRON_SECRET to the URL." },
      { status: 401 },
    );
  }

  try {
    // Levels
    const levelIdBySlug = new Map<string, string>();
    for (const def of LEVEL_DEFINITIONS) {
      const [row] = await db
        .insert(levels)
        .values({
          slug: def.slug,
          order: def.order,
          title: def.title,
          badgeEmoji: def.badgeEmoji,
          description: def.description,
          checkpointTarget: def.checkpointTarget,
          checkpointTotal: def.checkpointTotal,
          rewardXp: def.rewardXp,
        })
        .onConflictDoUpdate({
          target: levels.slug,
          set: {
            order: def.order,
            title: def.title,
            badgeEmoji: def.badgeEmoji,
            description: def.description,
            checkpointTarget: def.checkpointTarget,
            checkpointTotal: def.checkpointTotal,
            rewardXp: def.rewardXp,
          },
        })
        .returning({ id: levels.id });
      levelIdBySlug.set(def.slug, row.id);
    }

    // Questions (evergreen seed bank)
    let created = 0;
    for (const q of SEED_QUESTIONS) {
      const levelId = levelIdBySlug.get(q.level);
      if (!levelId) continue;

      await db
        .insert(questions)
        .values({
          slug: q.slug,
          levelId,
          type: q.type,
          difficulty: q.difficulty,
          prompt: q.prompt,
          hint: q.hint,
          imagePrompt: q.imagePrompt ?? (q.imagePrompts?.join(" | ") || null),
          options: q.options,
          answer: q.answer,
          explanation: q.explanation,
          active: true,
        })
        .onConflictDoUpdate({
          target: questions.slug,
          set: {
            levelId,
            type: q.type,
            difficulty: q.difficulty,
            prompt: q.prompt,
            hint: q.hint,
            imagePrompt: q.imagePrompt ?? (q.imagePrompts?.join(" | ") || null),
            options: q.options,
            answer: q.answer,
            explanation: q.explanation,
            active: true,
          },
        });
      created++;
    }

    const [{ value: levelCount }] = await db.select({ value: count() }).from(levels);
    const [{ value: questionCount }] = await db.select({ value: count() }).from(questions);

    return NextResponse.json({
      ok: true,
      levels: levelCount,
      questions: questionCount,
      seededLevels: levelIdBySlug.size,
      seededQuestions: created,
    });
  } catch (error) {
    console.error("[seed] Failed.", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

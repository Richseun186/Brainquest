/**
 * Seed BrainQuest with its six levels and curated questions.
 *
 *   npm run seed              # levels + questions only
 *   npm run seed -- --images  # also generate + upload illustrations to Supabase Storage
 *
 * Idempotent: levels upsert on `slug`, questions upsert on `slug`, so you can
 * re-run it safely after editing the content bank.
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

import { count } from "drizzle-orm";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/server/db/schema";
import { questions, levels } from "../src/server/db/schema";
import { LEVEL_DEFINITIONS } from "../src/lib/levels";
import { SEED_QUESTIONS } from "../src/server/db/seed-data/questions";
import { generateAndUploadImage } from "./lib/images";

const WITH_IMAGES = process.argv.includes("--images") || process.env.WITH_IMAGES === "1";
let sqlClient: ReturnType<typeof postgres> | undefined;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Add it to .env.local first.");

  sqlClient = postgres(url, { max: 1, prepare: false });
  const db = drizzle(sqlClient, { schema, casing: "snake_case" });
  console.log("🌱 Seeding BrainQuest…");

  /* Levels ---------------------------------------------------------------- */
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
    console.log(`  • level ${def.order} ${def.badgeEmoji} ${def.title} (${def.slug})`);
  }

  /* Questions ------------------------------------------------------------- */
  let created = 0;
  let withImages = 0;
  for (const q of SEED_QUESTIONS) {
    const levelId = levelIdBySlug.get(q.level);
    if (!levelId) {
      console.warn(`  ! skipping ${q.slug}: unknown level ${q.level}`);
      continue;
    }

    const promptList = q.imagePrompts ?? (q.imagePrompt ? [q.imagePrompt] : []);
    let imageUrl: string | null = null;
    let imageUrls: string[] = [];
    if (WITH_IMAGES && promptList.length > 0) {
      const uploaded: string[] = [];
      for (let i = 0; i < promptList.length; i++) {
        try {
          uploaded.push(await generateAndUploadImage(promptList[i], { key: `${q.slug}-${i + 1}` }));
        } catch (error) {
          console.warn(`  ! image ${i + 1} failed for ${q.slug}: ${(error as Error).message}`);
        }
      }
      if (uploaded.length > 0) withImages++;
      if (q.type === "four_pics") imageUrls = uploaded;
      else imageUrl = uploaded[0] ?? null;
    }

    const imagePrompt = q.imagePrompt ?? (q.imagePrompts?.join(" | ") || null);

    await db
      .insert(questions)
      .values({
        slug: q.slug,
        levelId,
        type: q.type,
        difficulty: q.difficulty,
        prompt: q.prompt,
        hint: q.hint,
        imagePrompt,
        imageUrl,
        imageUrls,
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
          imagePrompt,
          options: q.options,
          answer: q.answer,
          explanation: q.explanation,
          active: true,
          ...(imageUrl ? { imageUrl } : {}),
          ...(imageUrls.length ? { imageUrls } : {}),
        },
      });
    created++;
  }

  const [{ value: questionCount }] = await db.select({ value: count() }).from(questions);

  console.log(`✅ Seeded ${levelIdBySlug.size} levels and ${created} questions.`);
  if (WITH_IMAGES) console.log(`🖼️  Uploaded ${withImages} illustrations to Supabase Storage.`);
  console.log(`📚 Question bank now holds ${questionCount} rows.`);
  console.log("   Tip: run `npm run db:studio` to browse the data.");
  await sqlClient.end();
}

main().catch(async (error) => {
  console.error("❌ Seed failed:", error);
  await sqlClient?.end({ timeout: 1 });
  process.exit(1);
});

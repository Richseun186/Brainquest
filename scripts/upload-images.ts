/**
 * Backfill question illustrations.
 *
 *   npm run images:upload            # only questions with no imageUrl
 *   npm run images:upload -- --all   # regenerate every illustration
 *
 * Generates an image from each question's `imagePrompt` and stores it in Supabase
 * Storage, then writes the public URL back to the row.
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

import { eq } from "drizzle-orm";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/server/db/schema";
import { questions } from "../src/server/db/schema";
import { generateAndUploadImage } from "./lib/images";

const ALL = process.argv.includes("--all");
let sqlClient: ReturnType<typeof postgres> | undefined;

/** Split a stored `imagePrompt` into one prompt (or four for a 4-pics question). */
function promptsFor(q: { type: string; imagePrompt: string | null }): string[] {
  if (!q.imagePrompt) return [];
  if (q.type === "four_pics") {
    return q.imagePrompt
      .split("|")
      .map((p) => p.trim())
      .filter(Boolean);
  }
  return [q.imagePrompt];
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Add it to .env.local first.");
  sqlClient = postgres(url, { max: 1, prepare: false });
  const db = drizzle(sqlClient, { schema, casing: "snake_case" });
  const all = await db.select().from(questions);
  // Missing art = no single image, and no four-pics image set.
  const rows = ALL
    ? all
    : all.filter((q) => (q.type === "four_pics" ? q.imageUrls.length === 0 : !q.imageUrl));

  console.log(`🖼️  Generating illustrations for ${rows.length} question(s)…`);
  let ok = 0;
  for (const q of rows) {
    const prompts = promptsFor(q);
    if (prompts.length === 0) {
      console.warn(`  ! ${q.slug ?? q.id}: no imagePrompt, skipping`);
      continue;
    }
    try {
      const uploaded: string[] = [];
      for (let i = 0; i < prompts.length; i++) {
        uploaded.push(await generateAndUploadImage(prompts[i], { key: `${q.slug ?? q.id}-${i + 1}` }));
      }
      if (q.type === "four_pics") {
        await db.update(questions).set({ imageUrls: uploaded }).where(eq(questions.id, q.id));
      } else if (uploaded[0]) {
        await db.update(questions).set({ imageUrl: uploaded[0] }).where(eq(questions.id, q.id));
      }
      ok++;
      console.log(`  ✓ ${q.slug ?? q.id}${uploaded.length > 1 ? ` (${uploaded.length} images)` : ""}`);
    } catch (error) {
      console.warn(`  ! ${q.slug ?? q.id}: ${(error as Error).message}`);
    }
  }
  console.log(`✅ Uploaded ${ok}/${rows.length} illustrations.`);
  await sqlClient.end();
}

main().catch(async (error) => {
  console.error("❌ Image upload failed:", error);
  await sqlClient?.end({ timeout: 1 });
  process.exit(1);
});

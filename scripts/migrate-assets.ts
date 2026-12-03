/**
 * Copy legacy public Vercel Blob illustrations into Supabase Storage.
 *
 * Requires DATABASE_URL to point at the Supabase database and the Supabase
 * Storage environment variables. The source Blob URLs remain untouched.
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

import { eq } from "drizzle-orm";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/server/db/schema";
import { questions } from "../src/server/db/schema";
import { uploadBytes } from "../src/server/blob";

const LEGACY_BLOB_SUFFIX = ".public.blob.vercel-storage.com";
const CONTENT_TYPES: Record<string, string> = {
  avif: "image/avif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  webp: "image/webp",
};

function isLegacyBlobUrl(value: string) {
  try {
    return new URL(value).hostname.endsWith(LEGACY_BLOB_SUFFIX);
  } catch {
    return false;
  }
}

async function copyImage(url: string, slug: string, index: number): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Image download failed with status ${response.status}.`);

  const source = new URL(url);
  const extension = source.pathname.split(".").pop()?.toLowerCase() ?? "png";
  const contentType = response.headers.get("content-type")?.split(";")[0] ??
    CONTENT_TYPES[extension] ??
    "image/png";
  const bytes = Buffer.from(await response.arrayBuffer());
  const uploaded = await uploadBytes(
    `legacy/${slug}/${index}.${CONTENT_TYPES[extension] ? extension : "png"}`,
    bytes,
    contentType,
  );
  return uploaded.url;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL must point to the Supabase database.");

  const sql = postgres(databaseUrl, { max: 1, prepare: false });
  const db = drizzle(sql, { schema, casing: "snake_case" });
  let copied = 0;

  try {
    const rows = await db.select().from(questions);
    for (const question of rows) {
      let changed = false;
      let imageUrl = question.imageUrl;
      const imageUrls = [...(question.imageUrls ?? [])];
      const slug = question.slug ?? question.id;

      if (imageUrl && isLegacyBlobUrl(imageUrl)) {
        imageUrl = await copyImage(imageUrl, slug, 0);
        changed = true;
        copied++;
      }

      for (let i = 0; i < imageUrls.length; i++) {
        if (!isLegacyBlobUrl(imageUrls[i])) continue;
        imageUrls[i] = await copyImage(imageUrls[i], slug, i + 1);
        changed = true;
        copied++;
      }

      if (changed) {
        await db
          .update(questions)
          .set({ imageUrl, imageUrls })
          .where(eq(questions.id, question.id));
        console.log(`Copied images for ${slug}.`);
      }
    }
  } finally {
    await sql.end();
  }

  console.log(`Finished. Copied ${copied} image(s) to Supabase Storage.`);
}

main().catch((error) => {
  console.error("Asset migration failed:", error);
  process.exit(1);
});

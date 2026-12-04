import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { getRedis } from "@/server/redis";
import { isCronAuthorized } from "@/server/cron-auth";
import { optionalEnv } from "@/server/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A self-check for the deployed environment. Open it in a browser (no tools
 * needed) to see exactly which backing service is failing:
 *
 *   https://<your-domain>/api/diagnostic?secret=$CRON_SECRET
 *
 * It never returns secret values — only whether each variable is set — and it
 * test-connects to Postgres and Redis separately so a failure is unambiguous.
 */
const ENV_KEYS = [
  "DATABASE_URL",
  "AUTH_SECRET",
  "AUTH_URL",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
  "CRON_SECRET",
  "BLOB_READ_WRITE_TOKEN",
  "ADMIN_EMAILS",
  "BREVO_API_KEY",
  "EMAIL_FROM",
] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized. Add ?secret=$CRON_SECRET to the URL." },
      { status: 401 },
    );
  }

  const env: Record<string, boolean> = {};
  for (const key of ENV_KEYS) env[key] = Boolean(optionalEnv(key));

  // Connectivity + table existence: selecting a single column fails loudly if the
  // database is unreachable or the `users` table is missing.
  let database: { ok: boolean; error?: string };
  try {
    await db.select({ id: users.id }).from(users).limit(1);
    database = { ok: true };
  } catch (error) {
    database = { ok: false, error: errorMessage(error) };
  }

  // The username/password auth columns added by migration 0003. If this fails
  // while `database.ok` is true, the migration was never applied to this DB.
  let authColumns: { ok: boolean; error?: string };
  try {
    await db
      .select({ username: users.username, passwordHash: users.passwordHash })
      .from(users)
      .limit(1);
    authColumns = { ok: true };
  } catch (error) {
    authColumns = { ok: false, error: errorMessage(error) };
  }

  let redis: { ok: boolean; error?: string };
  try {
    await getRedis().ping();
    redis = { ok: true };
  } catch (error) {
    redis = { ok: false, error: errorMessage(error) };
  }

  const ok = database.ok && authColumns.ok && redis.ok;
  return NextResponse.json(
    { ok, env, database, authColumns, redis },
    { status: 200 },
  );
}

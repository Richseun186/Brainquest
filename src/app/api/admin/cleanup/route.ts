import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { isCronAuthorized } from "@/server/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Deletes a throwaway/test account by username. Guarded by the same
 * `CRON_SECRET` as the cron + diagnostic endpoints so it can be run from any
 * browser:
 *
 *   https://<your-domain>/api/admin/cleanup?secret=$CRON_SECRET&username=diag_257583
 *
 * All of the user's rows (sessions, attempts, progress, help usage,
 * leaderboard snapshots, accounts) are removed by ON DELETE CASCADE.
 */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized. Add ?secret=$CRON_SECRET to the URL." },
      { status: 401 },
    );
  }

  const username = new URL(req.url).searchParams.get("username")?.toLowerCase();
  if (!username) {
    return NextResponse.json(
      { error: "Missing ?username=<username> to delete." },
      { status: 400 },
    );
  }

  const deleted = await db
    .delete(users)
    .where(eq(users.username, username))
    .returning({ id: users.id });

  return NextResponse.json({ ok: true, username, deleted: deleted.length });
}

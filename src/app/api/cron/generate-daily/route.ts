import { NextResponse, type NextRequest } from "next/server";
import { isCronAuthorized } from "@/server/cron-auth";
import { generateDailyQuestions } from "@/server/generator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Generates today's fresh, auto-generated questions for every level.
 *
 * Triggered on a schedule by an external monitor (see README). Idempotent and
 * self-limiting: re-running it the same day only creates whatever is still
 * missing, and it stops early to fit the serverless time budget. A missing AI
 * key is fine — the template generator and the curated bank cover it.
 */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const report = await generateDailyQuestions({ deadlineMs: 50_000 });
    return NextResponse.json({ ok: true, ranAt: new Date().toISOString(), ...report });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Generation failed." },
      { status: 500 },
    );
  }
}

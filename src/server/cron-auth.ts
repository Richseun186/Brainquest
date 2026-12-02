import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
 * `?secret=` is also accepted so a run can be triggered by hand while testing
 * (e.g. `curl "https://…/api/cron/generate-daily?secret=$CRON_SECRET"`).
 */
export function isCronAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = req.headers.get("authorization") ?? "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7) : "";
  const query = new URL(req.url).searchParams.get("secret") ?? "";
  const provided = bearer || query;
  return provided.length > 0 && safeEqual(provided, secret);
}

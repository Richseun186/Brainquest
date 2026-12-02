import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Guards the `/api/cron/*` endpoints. Accepts the secret as
 * `Authorization: Bearer $CRON_SECRET`, or as `?secret=` so an external
 * scheduler such as UptimeRobot can trigger a run over a plain GET:
 * `https://…/api/cron/generate-daily?secret=$CRON_SECRET`.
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

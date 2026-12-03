import { createHash } from "node:crypto";
import { rateLimit } from "@/server/rate-limit";

/** Rate-limit identifiers are hashed so raw usernames and IPs are not stored in Redis keys. */
export async function checkAuthRateLimit(
  bucket: string,
  identifier: string,
  limit: number,
  windowSec: number,
): Promise<boolean> {
  const id = createHash("sha256").update(identifier).digest("hex");
  const result = await rateLimit({ bucket, id, limit, windowSec });
  return result.success;
}

export function requestIp(request: { headers: Headers }): string {
  const realIp = request.headers.get("x-real-ip");
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return realIp || forwarded || "unknown";
}

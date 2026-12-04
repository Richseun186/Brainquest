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
  try {
    const result = await rateLimit({ bucket, id, limit, windowSec });
    return result.success;
  } catch (error) {
    // Rate limiting is best-effort anti-abuse, not a security boundary. If Redis
    // is unreachable or misconfigured we allow the request rather than locking
    // every student out of registering or signing in — and log loudly so the
    // misconfiguration gets fixed.
    console.warn(`[auth] Rate limiter unavailable (bucket "${bucket}"); allowing request.`, error);
    return true;
  }
}

export function requestIp(request: { headers: Headers }): string {
  const realIp = request.headers.get("x-real-ip");
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return realIp || forwarded || "unknown";
}

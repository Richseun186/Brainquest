import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkAuthRateLimit, requestIp } from "@/server/auth-limits";
import { consumePasswordReset } from "@/server/password-reset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resetSchema = z.object({
  uid: z.string().uuid(),
  token: z.string().min(10).max(200),
  password: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).origin !== req.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Choose a password of at least 8 characters." },
      { status: 400 },
    );
  }

  const allowed = await checkAuthRateLimit("password-reset-submit", requestIp(req), 10, 60 * 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  const result = await consumePasswordReset(
    parsed.data.uid,
    parsed.data.token,
    parsed.data.password,
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

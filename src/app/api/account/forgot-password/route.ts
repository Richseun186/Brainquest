import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkAuthRateLimit, requestIp } from "@/server/auth-limits";
import { isMailConfigured } from "@/server/mail";
import { appBaseUrl, createPasswordReset } from "@/server/password-reset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({ email: z.string().trim().email().max(200) });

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

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const [ipAllowed, emailAllowed] = await Promise.all([
    checkAuthRateLimit("password-reset-ip", requestIp(req), 5, 60 * 60),
    checkAuthRateLimit("password-reset-email", parsed.data.email, 3, 60 * 60),
  ]);
  if (!ipAllowed || !emailAllowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429 },
    );
  }

  if (!isMailConfigured()) {
    console.warn(
      "[auth] Password reset requested but email is not configured. Set BREVO_API_KEY and EMAIL_FROM.",
    );
  } else {
    try {
      await createPasswordReset(parsed.data.email, appBaseUrl(req.nextUrl.origin));
    } catch (error) {
      console.error("[auth] Failed to send password reset email.", error);
    }
  }

  // Always the same generic reply so the endpoint can't be used to discover
  // which email addresses have accounts.
  return NextResponse.json({ ok: true });
}

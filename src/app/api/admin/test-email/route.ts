import { NextResponse, type NextRequest } from "next/server";
import { optionalEnv } from "@/server/env";
import { isCronAuthorized } from "@/server/cron-auth";
import { isMailConfigured, sendMail } from "@/server/mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Fires one real email so Brevo can be verified without going through the
 * sign-up flow. Guarded by the same `CRON_SECRET` as the other admin routes:
 *
 *   https://<your-domain>/api/admin/test-email?secret=$CRON_SECRET&to=you@gmail.com
 *
 * `to` is optional; it defaults to EMAIL_FROM.
 */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized. Add ?secret=$CRON_SECRET to the URL." },
      { status: 401 },
    );
  }

  if (!isMailConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Email not configured. Set BREVO_API_KEY and EMAIL_FROM in Vercel, then redeploy." },
      { status: 500 },
    );
  }

  const to = new URL(req.url).searchParams.get("to") || optionalEnv("EMAIL_FROM")!;

  try {
    await sendMail({
      to,
      subject: "BrainQuest test email",
      text: "This is a test email from BrainQuest. If you received it, Brevo is configured correctly and password-reset emails will work.",
      html: '<div style="font-family:sans-serif"><h2>BrainQuest email works 🎉</h2><p>If you received this, Brevo is configured correctly and password-reset emails will be delivered.</p></div>',
    });
    return NextResponse.json({ ok: true, to });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

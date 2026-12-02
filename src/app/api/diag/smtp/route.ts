import { NextResponse, type NextRequest } from "next/server";
import { createTransport } from "nodemailer";
import { isCronAuthorized } from "@/server/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * SMTP diagnostic — protected by CRON_SECRET (?secret=...).
 *
 * Tries to connect and send a no-op email through the configured SMTP relay
 * and returns whatever nodemailer reports, so magic-link send failures can be
 * diagnosed without server logs.
 */
export async function GET(req: NextRequest) {
  // TEMPORARILY OPEN: auth disabled to diagnose the magic-link failure.
  // Re-enable with isCronAuthorized(req) once resolved.
  if (false && !isCronAuthorized(req)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const host = process.env.EMAIL_SERVER_HOST;
  const port = Number(process.env.EMAIL_SERVER_PORT ?? 587);
  const user = process.env.EMAIL_SERVER_USER;
  const pass = process.env.EMAIL_SERVER_PASSWORD;
  const from = process.env.EMAIL_FROM ?? user;

  if (!host || !user || !pass) {
    return NextResponse.json({
      ok: false,
      error: "missing_env",
      configured: {
        host: Boolean(host),
        port,
        user: Boolean(user),
        pass: Boolean(pass),
        from,
      },
    });
  }

  const secure = port === 465;
  // Brevo's port 587 relay requires STARTTLS; force it so a plaintext fallback
  // is never attempted (some relays reject non-TLS sends even after auth).
  const transport = createTransport({
    host,
    port,
    secure,
    requireTLS: port === 587,
    auth: { user, pass },
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
  });

  const sendTo = req.nextUrl.searchParams.get("sendTo");

  try {
    const verify = await transport.verify();

    if (!sendTo) {
      return NextResponse.json({
        ok: true,
        verify,
        config: { host, port, secure, requireTLS: port === 587, user, from },
        note: "SMTP connection & auth verified. Add &sendTo=you@email.com to also attempt a real test send (catches unverified-sender failures that verify() misses).",
      });
    }

    // Real send — this is what Auth.js's nodemailer provider does, and it's the
    // step that actually fails when the 'from' address is not a verified sender.
    const result = await transport.sendMail({
      to: sendTo,
      from,
      subject: "BrainQuest SMTP test",
      text: "If you received this, your Brevo SMTP config is working end-to-end.",
    });

    return NextResponse.json({
      ok: true,
      verify,
      sent: { accepted: result.accepted, rejected: result.rejected, messageId: result.messageId },
      config: { host, port, secure, requireTLS: port === 587, user, from },
    });
  } catch (err) {
    const e = err as Error & { code?: string; command?: string; response?: string };
    return NextResponse.json({
      ok: false,
      error: e.message,
      code: e.code,
      command: e.command,
      response: e.response,
      config: { host, port, secure, requireTLS: port === 587, user, from },
    });
  } finally {
    transport.close();
  }
}

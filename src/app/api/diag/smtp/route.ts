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
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  // Vercel's serverless runtime blocks outbound SMTP entirely (DNS resolution
  // of any SMTP host fails with getaddrinfo EBUSY / EDNS). The diagnostic
  // route is meaningless on Vercel — use an HTTPS email provider instead.
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV !== undefined) {
    return NextResponse.json({
      ok: false,
      error:
        "smtp_blocked_on_vercel: Vercel blocks outbound SMTP (ports 25/465/587). " +
        "Remove EMAIL_SERVER_* env vars and set GMAIL_REFRESH_TOKEN (Gmail API) or " +
        "AUTH_RESEND_KEY (Resend) to send magic links over HTTPS instead.",
      hint: "Set GMAIL_REFRESH_TOKEN or AUTH_RESEND_KEY in Vercel → Settings → Environment Variables.",
    });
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
  // Port 587 uses STARTTLS; port 465 uses implicit TLS via `secure`.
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

  const isTransient = (e: unknown) => {
    const code = (e as { code?: string })?.code;
    if (code && ["EDNS", "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ESOCKET", "EPIPE"].includes(code))
      return true;
    return /EBUSY|EAI_AGAIN|getaddrinfo/i.test(String((e as Error)?.message ?? ""));
  };
  const retry = async <T,>(fn: () => Promise<T>, attempts = 3): Promise<T> => {
    let last: unknown;
    for (let i = 1; i <= attempts; i++) {
      try {
        return await fn();
      } catch (e) {
        last = e;
        if (!isTransient(e) || i === attempts) throw e;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** (i - 1)));
      }
    }
    throw last;
  };

  try {
    const verify = await retry(() => transport.verify());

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
    const result = await retry(() =>
      transport.sendMail({
        to: sendTo,
        from,
        subject: "BrainQuest SMTP test",
        text: "If you received this, your SMTP configuration is working end-to-end.",
      }),
    );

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

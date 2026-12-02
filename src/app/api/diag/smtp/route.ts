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
  const transport = createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
  });

  try {
    const verify = await transport.verify();
    return NextResponse.json({
      ok: true,
      verify,
      config: { host, port, secure, user, from },
      note: "SMTP connection verified. If magic links still fail, check that 'from' is a verified sender in Brevo.",
    });
  } catch (err) {
    const e = err as Error & { code?: string; command?: string; response?: string };
    return NextResponse.json({
      ok: false,
      error: e.message,
      code: e.code,
      command: e.command,
      response: e.response,
      config: { host, port, secure, user, from },
    });
  } finally {
    transport.close();
  }
}

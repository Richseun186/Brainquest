/**
 * Gmail REST API sender.
 *
 * Sends mail over HTTPS (gmail.googleapis.com) instead of SMTP, so it works on
 * hosts that block outbound SMTP — notably Vercel's serverless runtime, where
 * Gmail SMTP fails with `getaddrinfo EBUSY`. No custom domain is required:
 * messages are sent from the authenticated Gmail account.
 *
 * Required env vars:
 *   GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET — Google OAuth client
 *     (defaults to AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET if unset)
 *   GMAIL_REFRESH_TOKEN — long-lived refresh token with the
 *     https://www.googleapis.com/auth/gmail.send scope
 * Optional:
 *   GMAIL_SENDER_EMAIL — Gmail address to send from (used when EMAIL_FROM
 *     is not set)
 */

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const SEND_ENDPOINT = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

export type GmailConfig = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  from: string;
};

/** Reads Gmail API settings from the environment, or null when not configured. */
export function gmailConfigFromEnv(): GmailConfig | null {
  const clientId = process.env.GMAIL_CLIENT_ID ?? process.env.AUTH_GOOGLE_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET ?? process.env.AUTH_GOOGLE_SECRET;
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) return null;

  const from =
    process.env.EMAIL_FROM ??
    (process.env.GMAIL_SENDER_EMAIL ? `BrainQuest <${process.env.GMAIL_SENDER_EMAIL}>` : undefined);
  if (!from) return null;

  return { clientId, clientSecret, refreshToken, from };
}

async function getAccessToken(cfg: GmailConfig): Promise<string> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: cfg.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = (await res.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      `gmail_token_error: ${data.error ?? res.status} ${data.error_description ?? ""}`.trim(),
    );
  }
  return data.access_token;
}

/** RFC 2047-encode a header value when it contains non-ASCII characters. */
const encodeHeader = (value: string) =>
  /^[\x20-\x7e]*$/.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value, "utf-8").toString("base64")}?=`;

function buildRawMessage(msg: { from: string; to: string; subject: string; text: string; html: string }) {
  const boundary = `bq_${Math.random().toString(36).slice(2)}`;
  const headers = [
    `From: ${msg.from}`,
    `To: ${msg.to}`,
    `Subject: ${encodeHeader(msg.subject)}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ].join("\r\n");

  const body = [
    `--${boundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    Buffer.from(msg.text, "utf-8").toString("base64"),
    `--${boundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    Buffer.from(msg.html, "utf-8").toString("base64"),
    `--${boundary}--`,
    "",
  ].join("\r\n");

  return `${headers}\r\n\r\n${body}`;
}

/** Sends an email through the Gmail API using the configured refresh token. */
export async function sendViaGmail(
  cfg: GmailConfig,
  msg: { to: string; subject: string; text: string; html: string },
): Promise<void> {
  const accessToken = await getAccessToken(cfg);
  const raw = Buffer.from(
    buildRawMessage({ from: cfg.from, ...msg }),
    "utf-8",
  ).toString("base64url");

  const res = await fetch(SEND_ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`gmail_send_error: ${res.status} ${detail}`);
  }
}

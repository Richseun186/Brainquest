import { optionalEnv } from "@/server/env";

/**
 * True when the Brevo credentials needed to actually send mail are present.
 * When false the app still works — password reset simply logs a warning.
 */
export function isMailConfigured(): boolean {
  return Boolean(optionalEnv("BREVO_API_KEY") && optionalEnv("EMAIL_FROM"));
}

type Mail = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

/**
 * Sends a transactional email through Brevo's HTTP API.
 *
 * Brevo (not SMTP) is used on purpose: Vercel's serverless functions cannot hold
 * a reliable SMTP connection, which is why "Vercel blocks SMTP". Brevo lets you
 * verify a single sender address (even a Gmail) and send to anyone over HTTPS —
 * no custom domain required.
 *
 * Configure: BREVO_API_KEY (from Brevo → SMTP & API → API Keys) and EMAIL_FROM
 * (a sender address verified in Brevo → Senders).
 */
export async function sendMail({ to, subject, text, html }: Mail): Promise<void> {
  const apiKey = optionalEnv("BREVO_API_KEY");
  const from = optionalEnv("EMAIL_FROM");
  const fromName = optionalEnv("EMAIL_FROM_NAME") ?? "BrainQuest";

  if (!apiKey || !from) {
    throw new Error("Email is not configured. Set BREVO_API_KEY and EMAIL_FROM.");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify({
      sender: { email: from, name: fromName },
      to: [{ email: to }],
      subject,
      textContent: text,
      ...(html ? { htmlContent: html } : {}),
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Email send failed (${response.status}). ${detail}`.trim());
  }
}

import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { authVerificationTokens, users } from "@/server/db/schema";
import { hashPassword } from "@/server/password";
import { optionalEnv } from "@/server/env";
import { sendMail } from "@/server/mail";

/** How long a reset link stays valid. */
const RESET_TTL_MINUTES = 60;

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/**
 * Reset tokens reuse the existing `auth_verification_tokens` table
 * (identifier `pwreset:<userId>`, token = SHA-256 of the random value) so this
 * feature needs no schema change or migration.
 */
function resetIdentifier(userId: string): string {
  return `pwreset:${userId}`;
}

/** Public base URL for links in emails, preferring AUTH_URL when configured. */
export function appBaseUrl(fallbackOrigin: string): string {
  return (optionalEnv("AUTH_URL") ?? fallbackOrigin).replace(/\/+$/, "");
}

/**
 * Issues a one-time reset token for the account with this email and sends the
 * link. Returns `{ sent: false }` when no account matches — callers must keep
 * their HTTP response generic either way so this can't reveal which emails are
 * registered.
 */
export async function createPasswordReset(
  email: string,
  baseUrl: string,
): Promise<{ sent: boolean }> {
  const normalized = email.trim().toLowerCase();
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1);

  if (!user) return { sent: false };

  const raw = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);

  await db.insert(authVerificationTokens).values({
    identifier: resetIdentifier(user.id),
    token: hashToken(raw),
    expires,
  });

  const link = `${baseUrl}/reset-password?uid=${encodeURIComponent(user.id)}&token=${encodeURIComponent(raw)}`;

  await sendMail({
    to: normalized,
    subject: "Reset your BrainQuest password",
    text:
      "We received a request to reset your BrainQuest password.\n\n" +
      `Open this link to choose a new one (valid for ${RESET_TTL_MINUTES} minutes):\n${link}\n\n` +
      "If you didn't ask for this, you can safely ignore this email.",
    html:
      '<div style="font-family:sans-serif;line-height:1.5">' +
      "<h2>Reset your BrainQuest password</h2>" +
      "<p>We received a request to reset your password.</p>" +
      `<p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#5b5bd6;color:#fff;border-radius:10px;text-decoration:none;font-weight:bold">Choose a new password</a></p>` +
      `<p style="color:#666;font-size:13px">This link expires in ${RESET_TTL_MINUTES} minutes. If you didn't ask for this, ignore this email.</p>` +
      "</div>",
  });

  return { sent: true };
}

/**
 * Validates a reset token and, if valid, sets the new password and burns the
 * token (single-use). Returns a user-facing error string on failure.
 */
export async function consumePasswordReset(
  userId: string,
  rawToken: string,
  newPassword: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const identifier = resetIdentifier(userId);
  const tokenHash = hashToken(rawToken);

  const [row] = await db
    .select({ expires: authVerificationTokens.expires })
    .from(authVerificationTokens)
    .where(
      and(
        eq(authVerificationTokens.identifier, identifier),
        eq(authVerificationTokens.token, tokenHash),
      ),
    )
    .limit(1);

  if (!row) {
    return { ok: false, error: "This reset link is invalid or has already been used." };
  }
  if (row.expires.getTime() < Date.now()) {
    await db
      .delete(authVerificationTokens)
      .where(
        and(
          eq(authVerificationTokens.identifier, identifier),
          eq(authVerificationTokens.token, tokenHash),
        ),
      );
    return { ok: false, error: "This reset link has expired. Please request a new one." };
  }

  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) {
    return { ok: false, error: "This reset link is invalid or has already been used." };
  }

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(newPassword), updatedAt: new Date() })
    .where(eq(users.id, userId));

  await db
    .delete(authVerificationTokens)
    .where(
      and(
        eq(authVerificationTokens.identifier, identifier),
        eq(authVerificationTokens.token, tokenHash),
      ),
    );

  return { ok: true };
}

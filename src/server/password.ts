import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const COST = 1 << 15;
const MAX_MEMORY = 64 * 1024 * 1024;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      KEY_LENGTH,
      { N: COST, r: 8, p: 1, maxmem: MAX_MEMORY },
      (error, key) => (error ? reject(error) : resolve(key as Buffer)),
    );
  });
}

/** Hash a password with a per-user random salt using Node's built-in scrypt. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `scrypt$${COST}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

/** Verify a password hash without leaking comparison timing. */
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, costText, saltText, keyText] = encoded.split("$");
  const cost = Number(costText);
  if (algorithm !== "scrypt" || cost !== COST || !saltText || !keyText) return false;

  try {
    const salt = Buffer.from(saltText, "base64url");
    const expected = Buffer.from(keyText, "base64url");
    if (salt.length !== 16 || expected.length !== KEY_LENGTH) return false;

    const actual = await deriveKey(password, salt);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}


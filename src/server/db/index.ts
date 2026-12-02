import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export type Database = NeonHttpDatabase<typeof schema>;

/**
 * A syntactically valid connection string used only when DATABASE_URL is not
 * configured (e.g. `next build` before the Neon integration is wired up).
 *
 * Creating the Neon HTTP client does NOT open a socket — it only validates the
 * dialect so that adapters such as Auth.js's Drizzle adapter can recognise it.
 * No connection is attempted until the first real query.
 */
const PLACEHOLDER_URL = "postgresql://brainquest:brainquest@localhost:5432/brainquest";

function createDb(url: string): Database {
  return drizzle(neon(url), { schema, casing: "snake_case" });
}

/** The shared Drizzle client. Queries use the real DATABASE_URL when present. */
export const db: Database = createDb(process.env.DATABASE_URL || PLACEHOLDER_URL);

/**
 * Returns the client, but fails loudly if the database is not configured —
 * useful for scripts and actions that want a clear error message.
 */
export function getDb(): Database {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'Missing required environment variable "DATABASE_URL". Add it to .env.local (dev) or Vercel project settings (prod).',
    );
  }
  return db;
}

export { schema };
export * from "./schema";

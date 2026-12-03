import postgres from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

/**
 * A syntactically valid connection string used only during builds before the
 * Supabase project is configured. The postgres client opens no connection
 * until the first query.
 */
const PLACEHOLDER_URL = "postgresql://brainquest:brainquest@localhost:5432/brainquest";

const sql = postgres(process.env.DATABASE_URL || PLACEHOLDER_URL, {
  max: 1,
  prepare: false,
  idle_timeout: 20,
  connect_timeout: 10,
});

/** A single-connection client suits serverless Postgres poolers. */
export const db: Database = drizzle(sql, { schema, casing: "snake_case" });

/**
 * Returns the client, but fails loudly if the database is not configured —
 * useful for scripts and actions that want a clear error message.
 */
export function getDb(): Database {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'Missing required environment variable "DATABASE_URL". Add the Supabase connection string to .env.local or Netlify environment variables.',
    );
  }
  return db;
}

export { schema };
export * from "./schema";

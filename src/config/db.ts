import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../db/schemas/index.ts";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL environment variable is not set");
}

/**
 * Neon serverless SQL query client configured from `process.env.DATABASE_URL`.
 */
export const sql = neon(databaseUrl);

/**
 * Drizzle ORM instance backed by Neon HTTP driver and project schema.
 */
export const db = drizzle(sql, { schema });

/**
 * Verifies connectivity to the Neon PostgreSQL database by running `SELECT 1`.
 */
export async function checkDatabaseConnection(): Promise<void> {
  await sql`SELECT 1`;
}

/**
 * Ensures the `accounts` table has the latest auth/session columns and unique `number` constraint.
 */
export async function ensureAccountsSchema(): Promise<void> {
  await sql`
    ALTER TABLE accounts
    ADD COLUMN IF NOT EXISTS active_session_id TEXT,
    ADD COLUMN IF NOT EXISTS refresh_token_hash TEXT
  `;
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'accounts_number_unique'
      ) THEN
        ALTER TABLE accounts ADD CONSTRAINT accounts_number_unique UNIQUE (number);
      END IF;
    END $$;
  `;
}

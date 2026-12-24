import { neon } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../db/schemas/index.ts";
import { normalizePhoneNumber } from "../utils/phone.ts";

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
 * Ensures the `accounts` and `user_sessions` tables match the Drizzle schema,
 * removes legacy session columns from `accounts`, and normalizes stored phone numbers.
 */
export async function ensureAccountsSchema(): Promise<void> {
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

  await sql`
    ALTER TABLE accounts
    DROP COLUMN IF EXISTS active_session_id,
    DROP COLUMN IF EXISTS refresh_token_hash
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      refresh_token_hash TEXT NOT NULL,
      device_info TEXT,
      ip_address TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ,
      revoked_reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS user_sessions_account_active_idx
    ON user_sessions (account_id, is_active)
  `;

  const existingRows = await db
    .select({ id: schema.accounts.id, number: schema.accounts.number })
    .from(schema.accounts);

  for (const row of existingRows) {
    const normalized = normalizePhoneNumber(row.number);
    if (normalized && normalized !== row.number) {
      await db
        .update(schema.accounts)
        .set({ number: normalized })
        .where(eq(schema.accounts.id, row.id));
    }
  }
}

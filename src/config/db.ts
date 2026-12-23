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

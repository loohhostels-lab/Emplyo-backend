import { and, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "../config/db.ts";
import { accounts } from "../db/schemas/account.schema.ts";
import type {
  Account,
  AccountListFilters,
  CreateAccountInput,
  UpdateAccountInput,
} from "../models/account.model.ts";
import { AppError } from "../utils/appError.ts";

/**
 * Inserts a new account record into Neon PostgreSQL via Drizzle ORM.
 */
export async function createAccount(
  input: CreateAccountInput,
): Promise<Account> {
  const [created] = await db.insert(accounts).values(input).returning();

  if (!created) {
    throw new AppError(500, "Failed to create account");
  }
  return created;
}

/**
 * Retrieves accounts ordered newest-first, optionally filtered by department, employmentType, or search text.
 */
export async function getAllAccounts(
  filters: AccountListFilters = {},
): Promise<Account[]> {
  const conditions: SQL[] = [];

  if (filters.department) {
    conditions.push(eq(accounts.department, filters.department));
  }

  if (filters.employmentType) {
    conditions.push(eq(accounts.employmentType, filters.employmentType));
  }

  if (filters.search) {
    const pattern = `%${filters.search}%`;
    const searchCondition = or(
      ilike(accounts.name, pattern),
      ilike(accounts.email, pattern),
      ilike(accounts.employeeId, pattern),
      ilike(accounts.designation, pattern),
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  return db
    .select()
    .from(accounts)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(accounts.createdAt), desc(accounts.id));
}

/**
 * Retrieves a single account by ID or throws 404 if it does not exist.
 */
export async function getAccountById(id: string): Promise<Account> {
  const [account] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.id, id));

  if (!account) {
    throw new AppError(404, `Account with id ${id} not found`);
  }
  return account;
}

/**
 * Updates the specified fields of an account and refreshes `updatedAt`.
 */
export async function updateAccount(
  id: string,
  input: UpdateAccountInput,
): Promise<Account> {
  const hasUpdates = Object.values(input).some((value) => value !== undefined);
  if (!hasUpdates) {
    throw new AppError(400, "No fields provided to update");
  }

  const [updated] = await db
    .update(accounts)
    .set({
      ...input,
      updatedAt: new Date(),
    })
    .where(eq(accounts.id, id))
    .returning();

  if (!updated) {
    throw new AppError(404, `Account with id ${id} not found`);
  }
  return updated;
}

/**
 * Deletes an account by ID and throws 404 if no matching record exists.
 */
export async function deleteAccount(id: string): Promise<{ id: string }> {
  const [deleted] = await db
    .delete(accounts)
    .where(eq(accounts.id, id))
    .returning({ id: accounts.id });

  if (!deleted) {
    throw new AppError(404, `Account with id ${id} not found`);
  }
  return deleted;
}

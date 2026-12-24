import { randomUUID } from "node:crypto";
import { and, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "../config/db.ts";
import { accounts, type AccountRow } from "../db/schemas/account.schema.ts";
import type {
  Account,
  AccountListFilters,
  AuthTokenResult,
  CreateAccountInput,
  UpdateAccountInput,
} from "../models/account.model.ts";
import { AppError } from "../utils/appError.ts";
import {
  ACCESS_TOKEN_EXPIRES_IN,
  hashToken,
  signAccessToken,
  signRefreshToken,
} from "../utils/jwt.ts";

const publicAccountSelection = {
  id: accounts.id,
  name: accounts.name,
  email: accounts.email,
  number: accounts.number,
  gender: accounts.gender,
  dateOfBirth: accounts.dateOfBirth,
  address: accounts.address,
  city: accounts.city,
  workLocation: accounts.workLocation,
  emergencyContact: accounts.emergencyContact,
  employeeId: accounts.employeeId,
  department: accounts.department,
  designation: accounts.designation,
  joiningDate: accounts.joiningDate,
  employmentType: accounts.employmentType,
  profileImage: accounts.profileImage,
  createdAt: accounts.createdAt,
  updatedAt: accounts.updatedAt,
};

/**
 * Strips internal session/token columns before returning an account to API clients.
 */
export function toPublicAccount(row: AccountRow): Account {
  const { activeSessionId: _s, refreshTokenHash: _r, ...publicAccount } = row;
  return publicAccount;
}

/**
 * Inserts a new account and immediately issues a single-device Bearer session token pair.
 */
export async function createAccountWithSession(
  input: CreateAccountInput,
): Promise<AuthTokenResult> {
  const accountId = randomUUID();
  const sessionId = randomUUID();

  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken({ accountId, sessionId, number: input.number }),
    signRefreshToken({ accountId, sessionId, number: input.number }),
  ]);

  const [created] = await db
    .insert(accounts)
    .values({
      id: accountId,
      ...input,
      activeSessionId: sessionId,
      refreshTokenHash: hashToken(refreshToken),
    })
    .returning(publicAccountSelection);

  if (!created) {
    throw new AppError(500, "Failed to create account");
  }

  return {
    account: created,
    accessToken,
    refreshToken,
    tokenType: "Bearer",
    expiresIn: ACCESS_TOKEN_EXPIRES_IN,
  };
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
      ilike(accounts.number, pattern),
      ilike(accounts.employeeId, pattern),
      ilike(accounts.designation, pattern),
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  return db
    .select(publicAccountSelection)
    .from(accounts)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(accounts.createdAt), desc(accounts.id));
}

/**
 * Retrieves a single account by ID or throws 404 if it does not exist.
 */
export async function getAccountById(id: string): Promise<Account> {
  const [account] = await db
    .select(publicAccountSelection)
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
    .returning(publicAccountSelection);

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

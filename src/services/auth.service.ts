import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../config/db.ts";
import { accounts, type AccountRow } from "../db/schemas/account.schema.ts";
import type { AuthTokenResult } from "../models/account.model.ts";
import { validateCreateAccount } from "../utils/accountValidation.ts";
import { AppError } from "../utils/appError.ts";
import {
  ACCESS_TOKEN_EXPIRES_IN,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt.ts";
import { createAccountWithSession, toPublicAccount } from "./account.service.ts";

/**
 * Rotates the single active session for an existing account, invalidating any prior device session.
 */
async function rotateAccountSession(row: AccountRow): Promise<AuthTokenResult> {
  const sessionId = randomUUID();

  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken({ accountId: row.id, sessionId, number: row.number }),
    signRefreshToken({ accountId: row.id, sessionId, number: row.number }),
  ]);

  const [updated] = await db
    .update(accounts)
    .set({
      activeSessionId: sessionId,
      refreshTokenHash: hashToken(refreshToken),
      updatedAt: new Date(),
    })
    .where(eq(accounts.id, row.id))
    .returning();

  if (!updated) {
    throw new AppError(500, "Failed to update session");
  }

  return {
    account: toPublicAccount(updated),
    accessToken,
    refreshToken,
    tokenType: "Bearer",
    expiresIn: ACCESS_TOKEN_EXPIRES_IN,
  };
}

function parseNumberBody(rawBody: unknown): {
  body: Record<string, unknown>;
  number: string;
} {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    throw new AppError(400, "Request body must be a JSON object");
  }

  const body = rawBody as Record<string, unknown>;
  const rawNumber = body.number;
  const number = typeof rawNumber === "string" ? rawNumber.trim() : "";

  if (!number) {
    throw new AppError(400, "Validation failed", {
      number: "number is required",
    });
  }

  return { body, number };
}

/**
 * Checks whether a phone `number` is already registered in `accounts`.
 */
export async function checkNumberRegistered(rawBody: unknown): Promise<{
  number: string;
  registered: boolean;
}> {
  const { number } = parseNumberBody(rawBody);

  const [existing] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.number, number));

  return {
    number,
    registered: Boolean(existing),
  };
}

/**
 * Logs in an account by phone `number`. If the account does not exist yet and full
 * registration fields are provided in the request body, creates the account and issues tokens.
 */
export async function loginWithNumberOrCreate(rawBody: unknown): Promise<{
  created: boolean;
  result: AuthTokenResult;
}> {
  const { body, number } = parseNumberBody(rawBody);

  const [existing] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.number, number));

  if (existing) {
    return {
      created: false,
      result: await rotateAccountSession(existing),
    };
  }

  const hasAdditionalDetails = Object.keys(body).some(
    (key) => key !== "number" && body[key] !== undefined,
  );

  if (!hasAdditionalDetails) {
    throw new AppError(
      404,
      "Account not found for this number. Send full account details or call POST /api/v1/create-account.",
    );
  }

  const createInput = validateCreateAccount(body);
  const createdResult = await createAccountWithSession(createInput);
  return {
    created: true,
    result: createdResult,
  };
}

/**
 * Issues a fresh Access + Refresh token pair if the refresh token matches the active device session.
 */
export async function refreshSessionTokens(
  rawBody: unknown,
): Promise<AuthTokenResult> {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    throw new AppError(400, "Request body must be a JSON object");
  }

  const refreshToken = (rawBody as Record<string, unknown>).refreshToken;
  if (typeof refreshToken !== "string" || refreshToken.trim().length === 0) {
    throw new AppError(400, "refreshToken is required");
  }

  const token = refreshToken.trim();
  const payload = await verifyRefreshToken(token);

  const [row] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.id, payload.sub));

  if (!row) {
    throw new AppError(401, "Account no longer exists");
  }

  if (!row.activeSessionId) {
    throw new AppError(401, "Session logged out. Please login again");
  }

  if (row.activeSessionId !== payload.sessionId) {
    throw new AppError(401, "Session expired: logged in on another device");
  }

  if (row.refreshTokenHash !== hashToken(token)) {
    throw new AppError(401, "Invalid or rotated refresh token");
  }

  return rotateAccountSession(row);
}

/**
 * Clears the active session in DB so existing access/refresh tokens immediately stop working.
 */
export async function logoutAccountSession(accountId: string): Promise<void> {
  await db
    .update(accounts)
    .set({
      activeSessionId: null,
      refreshTokenHash: null,
      updatedAt: new Date(),
    })
    .where(eq(accounts.id, accountId));
}

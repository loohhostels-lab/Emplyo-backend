import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../config/db.ts";
import { accounts, type Account } from "../db/schemas/account.schema.ts";
import { userSessions } from "../db/schemas/session.schema.ts";
import type { AuthTokenResult } from "../models/account.model.ts";
import { validateCreateAccount } from "../utils/accountValidation.ts";
import { AppError } from "../utils/appError.ts";
import {
  ACCESS_TOKEN_EXPIRES_IN,
  getRefreshExpiryDate,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt.ts";
import { requireNormalizedPhoneNumber } from "../utils/phone.ts";
import {
  createAccountWithSession,
  type SessionClientMeta,
} from "./account.service.ts";

/**
 * Revokes all active sessions for an account and creates a fresh single-device session row.
 */
async function createSingleDeviceSession(
  account: Account,
  meta: SessionClientMeta = {},
): Promise<AuthTokenResult> {
  const now = new Date();
  const sessionId = randomUUID();

  await db
    .update(userSessions)
    .set({
      isActive: false,
      revokedAt: now,
      revokedReason: "logged_in_on_another_device",
      updatedAt: now,
    })
    .where(
      and(
        eq(userSessions.accountId, account.id),
        eq(userSessions.isActive, true),
      ),
    );

  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken({ accountId: account.id, sessionId, number: account.number }),
    signRefreshToken({ accountId: account.id, sessionId, number: account.number }),
  ]);

  await db.insert(userSessions).values({
    id: sessionId,
    accountId: account.id,
    refreshTokenHash: hashToken(refreshToken),
    deviceInfo: meta.deviceInfo ?? null,
    ipAddress: meta.ipAddress ?? null,
    isActive: true,
    expiresAt: getRefreshExpiryDate(),
  });

  return {
    account,
    accessToken,
    refreshToken,
    tokenType: "Bearer",
    expiresIn: ACCESS_TOKEN_EXPIRES_IN,
  };
}

function parseBodyObject(rawBody: unknown): Record<string, unknown> {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    throw new AppError(400, "Request body must be a JSON object");
  }
  return rawBody as Record<string, unknown>;
}

/**
 * Checks whether a normalized phone `number` is already registered in `accounts`.
 */
export async function checkNumberRegistered(rawBody: unknown): Promise<{
  number: string;
  registered: boolean;
}> {
  const body = parseBodyObject(rawBody);
  const number = requireNormalizedPhoneNumber(body.number);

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
 * Logs in an account by normalized phone `number`, revoking any previous device session.
 * If the account does not exist yet and full registration fields are provided, creates it.
 */
export async function loginWithNumberOrCreate(
  rawBody: unknown,
  meta: SessionClientMeta = {},
): Promise<{
  created: boolean;
  result: AuthTokenResult;
}> {
  const body = parseBodyObject(rawBody);
  const number = requireNormalizedPhoneNumber(body.number);

  const [existing] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.number, number));

  if (existing) {
    return {
      created: false,
      result: await createSingleDeviceSession(existing, meta),
    };
  }

  const hasAdditionalDetails = Object.keys(body).some(
    (key) => key !== "number" && key !== "deviceInfo" && body[key] !== undefined,
  );

  if (!hasAdditionalDetails) {
    throw new AppError(
      404,
      "Account not found for this number. Send full account details or call POST /api/v1/create-account.",
    );
  }

  const createInput = validateCreateAccount(body);
  const createdResult = await createAccountWithSession(createInput, meta);
  return {
    created: true,
    result: createdResult,
  };
}

/**
 * Issues a fresh Access + Refresh token pair when the refresh token matches an active session row.
 */
export async function refreshSessionTokens(
  rawBody: unknown,
  meta: SessionClientMeta = {},
): Promise<AuthTokenResult> {
  const body = parseBodyObject(rawBody);
  const refreshToken = body.refreshToken;
  if (typeof refreshToken !== "string" || refreshToken.trim().length === 0) {
    throw new AppError(400, "refreshToken is required");
  }

  const token = refreshToken.trim();
  const payload = await verifyRefreshToken(token);

  const [session] = await db
    .select()
    .from(userSessions)
    .where(
      and(
        eq(userSessions.id, payload.sessionId),
        eq(userSessions.accountId, payload.sub),
      ),
    );

  if (!session) {
    throw new AppError(401, "Session not found. Please login again");
  }

  if (!session.isActive) {
    if (session.revokedReason === "logged_in_on_another_device") {
      throw new AppError(
        401,
        "Session expired: logged in on another device",
        undefined,
        "SESSION_REVOKED",
      );
    }
    throw new AppError(
      401,
      "Session logged out. Please login again",
      undefined,
      "SESSION_LOGGED_OUT",
    );
  }

  if (session.expiresAt <= new Date()) {
    await db
      .update(userSessions)
      .set({
        isActive: false,
        revokedAt: new Date(),
        revokedReason: "refresh_token_expired",
        updatedAt: new Date(),
      })
      .where(eq(userSessions.id, session.id));
    throw new AppError(401, "Refresh token expired. Please login again");
  }

  if (session.refreshTokenHash !== hashToken(token)) {
    throw new AppError(401, "Invalid or rotated refresh token");
  }

  const [account] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.id, payload.sub));

  if (!account) {
    throw new AppError(401, "Account no longer exists");
  }

  const [newAccessToken, newRefreshToken] = await Promise.all([
    signAccessToken({
      accountId: account.id,
      sessionId: session.id,
      number: account.number,
    }),
    signRefreshToken({
      accountId: account.id,
      sessionId: session.id,
      number: account.number,
    }),
  ]);

  await db
    .update(userSessions)
    .set({
      refreshTokenHash: hashToken(newRefreshToken),
      expiresAt: getRefreshExpiryDate(),
      deviceInfo: meta.deviceInfo ?? session.deviceInfo,
      ipAddress: meta.ipAddress ?? session.ipAddress,
      updatedAt: new Date(),
    })
    .where(eq(userSessions.id, session.id));

  return {
    account,
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    tokenType: "Bearer",
    expiresIn: ACCESS_TOKEN_EXPIRES_IN,
  };
}

/**
 * Revokes the current session row in `user_sessions`.
 */
export async function logoutAccountSession(sessionId: string): Promise<void> {
  const now = new Date();
  await db
    .update(userSessions)
    .set({
      isActive: false,
      revokedAt: now,
      revokedReason: "user_logout",
      updatedAt: now,
    })
    .where(eq(userSessions.id, sessionId));
}

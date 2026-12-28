import { and, eq } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db } from "../config/db.ts";
import { accounts, type Account } from "../db/schemas/account.schema.ts";
import { userSessions } from "../db/schemas/session.schema.ts";
import { AppError } from "../utils/appError.ts";
import { verifyAccessToken } from "../utils/jwt.ts";

export interface AuthContext {
  accountId: string;
  sessionId: string;
  account: Account;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Verifies the Bearer access token and validates the active session in `user_sessions`.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new AppError(401, "Authorization Bearer token is required");
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    throw new AppError(401, "Authorization Bearer token is required");
  }

  const payload = await verifyAccessToken(token);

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
    throw new AppError(401, "Session expired. Please login again");
  }

  const [account] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.id, payload.sub));

  if (!account) {
    throw new AppError(401, "Account no longer exists");
  }

  req.auth = {
    accountId: account.id,
    sessionId: session.id,
    account,
  };

  next();
}

/**
 * Restricts route access to accounts with `ADMIN` or `MANAGER` role.
 */
export function requireAdminOrManager(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.auth) {
    throw new AppError(401, "Unauthorized");
  }

  const role = req.auth.account.role;
  if (role !== "ADMIN" && role !== "MANAGER") {
    throw new AppError(
      403,
      "Forbidden: ADMIN or MANAGER role is required",
      undefined,
      "FORBIDDEN",
    );
  }

  next();
}

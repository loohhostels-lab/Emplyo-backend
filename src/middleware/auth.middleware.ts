import { eq } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db } from "../config/db.ts";
import { accounts, type Account } from "../db/schemas/account.schema.ts";
import { toPublicAccount } from "../services/account.service.ts";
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
 * Verifies the Bearer access token and enforces single-device active session matching.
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
    throw new AppError(
      401,
      "Session expired: logged in on another device",
    );
  }

  req.auth = {
    accountId: row.id,
    sessionId: row.activeSessionId,
    account: toPublicAccount(row),
  };

  next();
}

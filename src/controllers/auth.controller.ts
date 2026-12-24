import type { Request, Response } from "express";
import type { SessionClientMeta } from "../services/account.service.ts";
import {
  checkNumberRegistered,
  loginWithNumberOrCreate,
  logoutAccountSession,
  refreshSessionTokens,
} from "../services/auth.service.ts";
import { AppError } from "../utils/appError.ts";

export function extractSessionClientMeta(req: Request): SessionClientMeta {
  const bodyDevice =
    req.body &&
    typeof req.body === "object" &&
    !Array.isArray(req.body) &&
    typeof (req.body as Record<string, unknown>).deviceInfo === "string"
      ? (req.body as Record<string, string>).deviceInfo?.trim()
      : null;

  const userAgent =
    typeof req.headers["user-agent"] === "string"
      ? req.headers["user-agent"]
      : null;

  return {
    deviceInfo: bodyDevice || userAgent || null,
    ipAddress: req.ip || null,
  };
}

/**
 * Checks whether a phone number is already registered (`POST /api/v1/auth/check-number`).
 */
export async function checkNumberHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await checkNumberRegistered(req.body);
  res.status(200).json({
    status: "ok",
    data: result,
  });
}

/**
 * Logs in via phone `number`, or creates an account if full details are provided (`POST /api/v1/auth/login`).
 */
export async function loginHandler(req: Request, res: Response): Promise<void> {
  const { created, result } = await loginWithNumberOrCreate(
    req.body,
    extractSessionClientMeta(req),
  );
  res.status(created ? 201 : 200).json({
    status: "ok",
    message: created
      ? "Account created and logged in successfully"
      : "Login successful",
    data: result,
  });
}

/**
 * Rotates access and refresh tokens for the active device session (`POST /api/v1/auth/refresh`).
 */
export async function refreshTokenHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await refreshSessionTokens(
    req.body,
    extractSessionClientMeta(req),
  );
  res.status(200).json({
    status: "ok",
    message: "Tokens refreshed successfully",
    data: result,
  });
}

/**
 * Returns the currently authenticated account (`GET /api/v1/auth/me`).
 */
export async function meHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "Unauthorized");
  }
  res.status(200).json({
    status: "ok",
    data: req.auth.account,
  });
}

/**
 * Logs out the current session by revoking it in `user_sessions` (`POST /api/v1/auth/logout`).
 */
export async function logoutHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "Unauthorized");
  }
  await logoutAccountSession(req.auth.sessionId);
  res.status(200).json({
    status: "ok",
    message: "Logged out successfully",
  });
}

import type { Request, Response } from "express";
import {
  checkNumberRegistered,
  loginWithNumberOrCreate,
  logoutAccountSession,
  refreshSessionTokens,
} from "../services/auth.service.ts";
import { AppError } from "../utils/appError.ts";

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
  const { created, result } = await loginWithNumberOrCreate(req.body);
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
  const result = await refreshSessionTokens(req.body);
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
 * Logs out the current session by clearing `activeSessionId` in DB (`POST /api/v1/auth/logout`).
 */
export async function logoutHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "Unauthorized");
  }
  await logoutAccountSession(req.auth.accountId);
  res.status(200).json({
    status: "ok",
    message: "Logged out successfully",
  });
}

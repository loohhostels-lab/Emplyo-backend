import type { Request, Response } from "express";
import {
  getAdminAppUsageReport,
  getAppUsageHistory,
  getDailyAppUsage,
  syncDailyAppUsage,
} from "../services/appUsage.service.ts";
import { AppError } from "../utils/appError.ts";
import {
  parseAdminAppUsageQuery,
  parseAppUsageHistoryQuery,
  parseSingleDayAppUsageQuery,
  validateSyncAppUsageInput,
} from "../utils/appUsageValidation.ts";

function getAuthenticatedUserId(req: Request): string {
  if (!req.auth) {
    throw new AppError(401, "Unauthorized");
  }
  return req.auth.accountId;
}

/**
 * Idempotent upsert of employee on-duty app usage (`POST /api/v1/duty/app-usage/sync`).
 */
export async function syncAppUsageHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const input = validateSyncAppUsageInput(req.body);
  const data = await syncDailyAppUsage(userId, input);
  res.status(200).json({
    success: true,
    status: "ok",
    message: "On duty app usage synced successfully.",
    data,
  });
}

/**
 * Fetches single-day on-duty app usage (`GET /api/v1/duty/app-usage`).
 */
export async function getAppUsageHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const options = parseSingleDayAppUsageQuery(
    req.query as Record<string, unknown>,
  );
  const data = await getDailyAppUsage(userId, options);
  res.status(200).json({
    success: true,
    status: "ok",
    message: "App usage fetched successfully.",
    data,
  });
}

/**
 * Fetches multi-day on-duty app usage summaries (`GET /api/v1/duty/app-usage/history`).
 */
export async function getAppUsageHistoryHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const options = parseAppUsageHistoryQuery(
    req.query as Record<string, unknown>,
  );
  const data = await getAppUsageHistory(userId, options);
  res.status(200).json({
    success: true,
    status: "ok",
    message: "App usage history fetched successfully.",
    data,
  });
}

/**
 * Admin/Manager paginated report of employee app usage (`GET /api/v1/admin/duty/app-usage`).
 */
export async function getAdminAppUsageHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const filters = parseAdminAppUsageQuery(
    req.query as Record<string, unknown>,
  );
  const data = await getAdminAppUsageReport(filters);
  res.status(200).json({
    success: true,
    status: "ok",
    message: "Admin app usage report fetched successfully.",
    data,
  });
}

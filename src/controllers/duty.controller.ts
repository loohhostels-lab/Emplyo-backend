import type { Request, Response } from "express";
import {
  endBreak,
  getDutyHistory,
  getDutyStatus,
  logCompletedBreak,
  startBreak,
  startDuty,
  stopDuty,
} from "../services/duty.service.ts";
import { AppError } from "../utils/appError.ts";
import {
  parseDutyActionInput,
  parseDutyDateQuery,
  parseDutyHistoryQuery,
  parseLogBreakInput,
  parseStartBreakInput,
} from "../utils/dutyValidation.ts";

function getAuthenticatedAccountId(req: Request): string {
  if (!req.auth) {
    throw new AppError(401, "Unauthorized");
  }
  return req.auth.accountId;
}

/**
 * Returns live duty status and today's working/break/attendance breakdown (`GET /api/v1/duty/status`).
 */
export async function getDutyStatusHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const accountId = getAuthenticatedAccountId(req);
  const dutyDate = parseDutyDateQuery(req.query.date);
  const dashboard = await getDutyStatus(accountId, dutyDate);
  res.status(200).json({
    status: "ok",
    data: dashboard,
  });
}

/**
 * Turns Duty ON (`POST /api/v1/duty/on`).
 */
export async function dutyOnHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const accountId = getAuthenticatedAccountId(req);
  const input = parseDutyActionInput(req.body);
  const result = await startDuty(accountId, input);
  res.status(201).json({
    status: "ok",
    message: "Duty turned ON successfully",
    data: result,
  });
}

/**
 * Turns Duty OFF (`POST /api/v1/duty/off`).
 */
export async function dutyOffHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const accountId = getAuthenticatedAccountId(req);
  const input = parseDutyActionInput(req.body);
  const result = await stopDuty(accountId, input);
  res.status(200).json({
    status: "ok",
    message: "Duty turned OFF successfully",
    data: result,
  });
}

/**
 * Starts a manual or automated break (`POST /api/v1/duty/break/start`).
 */
export async function startBreakHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const accountId = getAuthenticatedAccountId(req);
  const input = parseStartBreakInput(req.body);
  const result = await startBreak(accountId, input);
  res.status(201).json({
    status: "ok",
    message: "Break started successfully",
    data: result,
  });
}

/**
 * Ends the active break (`POST /api/v1/duty/break/end`).
 */
export async function endBreakHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const accountId = getAuthenticatedAccountId(req);
  const result = await endBreak(accountId);
  res.status(200).json({
    status: "ok",
    message: "Break ended successfully",
    data: result,
  });
}

/**
 * Logs a completed break interval (`POST /api/v1/duty/break/log`).
 */
export async function logBreakHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const accountId = getAuthenticatedAccountId(req);
  const input = parseLogBreakInput(req.body);
  const result = await logCompletedBreak(accountId, input);
  res.status(201).json({
    status: "ok",
    message: "Break logged successfully",
    data: result,
  });
}

/**
 * Returns daily duty history grouped by date (`GET /api/v1/duty/history`).
 */
export async function getDutyHistoryHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const accountId = getAuthenticatedAccountId(req);
  const filters = parseDutyHistoryQuery(req.query as Record<string, unknown>);
  const history = await getDutyHistory(accountId, filters);
  res.status(200).json({
    status: "ok",
    data: history,
  });
}

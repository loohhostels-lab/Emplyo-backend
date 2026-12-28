import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/appError.ts";

interface PostgresErrorLike {
  code?: string;
  constraint?: string;
  detail?: string;
  cause?: PostgresErrorLike;
}

function extractPostgresError(err: unknown): PostgresErrorLike | undefined {
  if (!err || typeof err !== "object") return undefined;
  const candidate = err as PostgresErrorLike;
  if (candidate.code) return candidate;
  if (candidate.cause && typeof candidate.cause === "object") {
    return candidate.cause;
  }
  return undefined;
}

/**
 * Handles unmatched routes with a standardized 404 JSON error.
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    status: "error",
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Global Express error-handling middleware translating AppError and Postgres errors into JSON.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      status: "error",
      ...(err.errorCode ? { error: err.errorCode } : {}),
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  const bodyParserErr = err as { type?: string; status?: number } | undefined;
  if (bodyParserErr?.type === "entity.too.large" || bodyParserErr?.status === 413) {
    res.status(413).json({
      success: false,
      status: "error",
      message: "Payload too large (max 512kb allowed)",
    });
    return;
  }

  const pgErr = extractPostgresError(err);
  if (pgErr?.code === "23505") {
    let message = "Account with these unique details already exists";
    if (pgErr.constraint?.includes("employee_id")) {
      message = "An account with this employeeId already exists";
    } else if (pgErr.constraint?.includes("number")) {
      message = "An account with this number already exists";
    } else if (pgErr.constraint?.includes("email")) {
      message = "An account with this email already exists";
    }

    res.status(409).json({
      success: false,
      status: "error",
      message,
    });
    return;
  }

  console.error("Unhandled server error:", err);
  res.status(500).json({
    success: false,
    status: "error",
    message: "Internal server error",
  });
}

import { BREAK_TYPES, type BreakType } from "../db/schemas/duty.schema.ts";
import type { DutyHistoryFilters } from "../models/duty.model.ts";
import { AppError } from "./appError.ts";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const IST_TIMEZONE = "Asia/Kolkata";

/**
 * Returns `YYYY-MM-DD` date string in `Asia/Kolkata` timezone by default.
 */
export function getLocalDutyDate(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

/**
 * Formats seconds as `00h 10m` for summary cards.
 */
export function formatHoursMinutes(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  return `${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m`;
}

/**
 * Formats seconds as `00:10:44` (`HH:MM:SS`) for the live working timer.
 */
export function formatTimerDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function isValidIsoDateOnly(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m! - 1 &&
    dt.getUTCDate() === d
  );
}

function asOptionalNote(rawBody: unknown): string | null {
  if (rawBody === undefined || rawBody === null) return null;
  if (typeof rawBody !== "object" || Array.isArray(rawBody)) {
    throw new AppError(400, "Request body must be a JSON object");
  }
  const note = (rawBody as Record<string, unknown>).note;
  if (note === undefined || note === null || note === "") return null;
  if (typeof note !== "string" || !note.trim()) {
    throw new AppError(400, "note must be a non-empty string or null");
  }
  return note.trim();
}

export function parseDutyActionInput(rawBody: unknown): { note: string | null } {
  return { note: asOptionalNote(rawBody) };
}

export function parseStartBreakInput(rawBody: unknown): {
  breakType: BreakType;
  reason: string | null;
} {
  if (rawBody === undefined || rawBody === null) {
    return { breakType: "MANUAL", reason: null };
  }
  if (typeof rawBody !== "object" || Array.isArray(rawBody)) {
    throw new AppError(400, "Request body must be a JSON object");
  }

  const body = rawBody as Record<string, unknown>;
  let breakType: BreakType = "MANUAL";
  if (body.breakType !== undefined) {
    if (
      typeof body.breakType !== "string" ||
      !BREAK_TYPES.includes(body.breakType.trim() as BreakType)
    ) {
      throw new AppError(
        400,
        `breakType must be one of: ${BREAK_TYPES.join(", ")}`,
      );
    }
    breakType = body.breakType.trim() as BreakType;
  }

  let reason: string | null = null;
  if (body.reason !== undefined && body.reason !== null && body.reason !== "") {
    if (typeof body.reason !== "string" || !body.reason.trim()) {
      throw new AppError(400, "reason must be a non-empty string or null");
    }
    reason = body.reason.trim();
  }

  return { breakType, reason };
}

export function parseLogBreakInput(rawBody: unknown): {
  shiftId: string | null;
  breakType: BreakType;
  reason: string | null;
  startTime: Date;
  endTime: Date;
} {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    throw new AppError(400, "Request body must be a JSON object");
  }

  const body = rawBody as Record<string, unknown>;
  const { breakType, reason } = parseStartBreakInput(body);

  let shiftId: string | null = null;
  if (body.shiftId !== undefined && body.shiftId !== null && body.shiftId !== "") {
    if (typeof body.shiftId !== "string" || !body.shiftId.trim()) {
      throw new AppError(400, "shiftId must be a non-empty string");
    }
    shiftId = body.shiftId.trim();
  }

  if (typeof body.startTime !== "string" || typeof body.endTime !== "string") {
    throw new AppError(
      400,
      "startTime and endTime ISO timestamps are required",
    );
  }

  const startTime = new Date(body.startTime);
  const endTime = new Date(body.endTime);

  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
    throw new AppError(400, "startTime and endTime must be valid ISO timestamps");
  }

  if (endTime <= startTime) {
    throw new AppError(400, "endTime must be after startTime");
  }

  return { shiftId, breakType, reason, startTime, endTime };
}

export function parseDutyDateQuery(rawDate: unknown): string {
  if (rawDate === undefined) {
    return getLocalDutyDate();
  }
  if (typeof rawDate !== "string" || !isValidIsoDateOnly(rawDate.trim())) {
    throw new AppError(400, "date must be a valid YYYY-MM-DD string");
  }
  return rawDate.trim();
}

export function parseDutyHistoryQuery(
  query: Record<string, unknown>,
): DutyHistoryFilters {
  const filters: DutyHistoryFilters = { limit: 30 };

  if (query.date !== undefined) {
    filters.date = parseDutyDateQuery(query.date);
  }
  if (query.from !== undefined) {
    filters.from = parseDutyDateQuery(query.from);
  }
  if (query.to !== undefined) {
    filters.to = parseDutyDateQuery(query.to);
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    throw new AppError(400, "'from' date cannot be after 'to' date");
  }
  if (query.limit !== undefined) {
    const parsed = Number(query.limit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      throw new AppError(400, "limit must be an integer between 1 and 100");
    }
    filters.limit = parsed;
  }

  return filters;
}

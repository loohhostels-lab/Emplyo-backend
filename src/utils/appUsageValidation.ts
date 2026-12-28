import type { DutyTimeRange } from "../db/schemas/appUsage.schema.ts";
import type {
  AdminAppUsageFilters,
  AppUsageEntryInput,
  HourlyUsageBucketInput,
  SyncAppUsageInput,
} from "../models/appUsage.model.ts";
import { AppError } from "./appError.ts";
import {
  getLocalDutyDate,
  isValidIsoDateOnly,
  parseDutyDateQuery,
} from "./dutyValidation.ts";

const MAX_APPS_PER_DAY = 100;
const MAX_HOURLY_BUCKETS_PER_APP = 48;
const MIN_FOREGROUND_MILLIS = 1000;
const MAX_FOREGROUND_MILLIS = 86_400_000;
const MAX_OPEN_COUNT = 10_000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

function parseIsoTimestamp(value: unknown, fieldPath: string): Date {
  if (typeof value !== "string" || !value.trim()) {
    throw new AppError(400, `${fieldPath} must be a valid ISO-8601 timestamp`);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(400, `${fieldPath} must be a valid ISO-8601 timestamp`);
  }
  return parsed;
}

function parseOptionalBoundedString(
  value: unknown,
  fieldPath: string,
  maxLength: number,
): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !value.trim()) {
    throw new AppError(400, `${fieldPath} must be a non-empty string or null`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(
      400,
      `${fieldPath} must not exceed ${maxLength} characters`,
    );
  }
  return trimmed;
}

function parseRequiredBoundedString(
  value: unknown,
  fieldPath: string,
  maxLength: number,
): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new AppError(400, `${fieldPath} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(
      400,
      `${fieldPath} must not exceed ${maxLength} characters`,
    );
  }
  return trimmed;
}

function parseBoundedInteger(
  value: unknown,
  fieldPath: string,
  min: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new AppError(400, `${fieldPath} must be an integer`);
  }
  if (value < min || value > max) {
    throw new AppError(
      400,
      `${fieldPath} must be between ${min} and ${max}`,
    );
  }
  return value;
}

/**
 * Validates and deduplicates `POST /api/v1/duty/app-usage/sync` payloads.
 */
export function validateSyncAppUsageInput(rawBody: unknown): SyncAppUsageInput {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    throw new AppError(400, "Request body must be a JSON object");
  }

  const body = rawBody as Record<string, unknown>;
  if ("iconBytes" in body) {
    throw new AppError(
      400,
      "iconBytes must not be sent; app icons stay on device",
    );
  }

  if (
    typeof body.dutyDate !== "string" ||
    !isValidIsoDateOnly(body.dutyDate.trim())
  ) {
    throw new AppError(400, "dutyDate must be a valid YYYY-MM-DD date");
  }
  const dutyDate = body.dutyDate.trim();
  const timezone = parseOptionalBoundedString(body.timezone, "timezone", 100);
  const deviceId = parseOptionalBoundedString(body.deviceId, "deviceId", 200);

  if (!Array.isArray(body.dutyRanges)) {
    throw new AppError(400, "dutyRanges must be an array");
  }

  const maxAllowedFutureMs = Date.now() + CLOCK_SKEW_MS;
  const dutyRanges: DutyTimeRange[] = body.dutyRanges.map((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new AppError(400, `dutyRanges[${idx}] must be an object`);
    }
    const range = item as Record<string, unknown>;
    const shiftId = parseOptionalBoundedString(
      range.shiftId,
      `dutyRanges[${idx}].shiftId`,
      120,
    );
    const start = parseIsoTimestamp(
      range.startTime,
      `dutyRanges[${idx}].startTime`,
    );
    const end = parseIsoTimestamp(range.endTime, `dutyRanges[${idx}].endTime`);

    if (end <= start) {
      throw new AppError(
        400,
        `dutyRanges[${idx}].endTime must be after startTime`,
      );
    }
    if (
      start.getTime() > maxAllowedFutureMs ||
      end.getTime() > maxAllowedFutureMs
    ) {
      throw new AppError(
        400,
        `dutyRanges[${idx}] timestamps cannot be in the future`,
      );
    }

    return {
      ...(shiftId ? { shiftId } : {}),
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    };
  });

  if (!Array.isArray(body.apps)) {
    throw new AppError(400, "apps must be an array");
  }
  if (body.apps.length > MAX_APPS_PER_DAY) {
    throw new AppError(
      400,
      `apps cannot exceed ${MAX_APPS_PER_DAY} items per day`,
    );
  }

  // Deduplicate apps by packageName cleanly, merging durations/counts/hourly buckets.
  const mergedByPackage = new Map<
    string,
    {
      packageName: string;
      appName: string;
      foregroundMillis: number;
      openCount: number;
      lastUsedAtMs: number | null;
      hourlyMap: Map<string, number>;
    }
  >();

  for (let i = 0; i < body.apps.length; i++) {
    const rawApp = body.apps[i];
    if (!rawApp || typeof rawApp !== "object" || Array.isArray(rawApp)) {
      throw new AppError(400, `apps[${i}] must be an object`);
    }
    const appObj = rawApp as Record<string, unknown>;
    if ("iconBytes" in appObj) {
      throw new AppError(
        400,
        `apps[${i}].iconBytes must not be sent; app icons stay on device`,
      );
    }

    const packageName = parseRequiredBoundedString(
      appObj.packageName,
      `apps[${i}].packageName`,
      200,
    );
    const appName = parseRequiredBoundedString(
      appObj.appName,
      `apps[${i}].appName`,
      100,
    );
    const foregroundMillis = parseBoundedInteger(
      appObj.foregroundMillis,
      `apps[${i}].foregroundMillis`,
      MIN_FOREGROUND_MILLIS,
      MAX_FOREGROUND_MILLIS,
    );
    const openCount = parseBoundedInteger(
      appObj.openCount,
      `apps[${i}].openCount`,
      1,
      MAX_OPEN_COUNT,
    );

    let lastUsedAtMs: number | null = null;
    if (appObj.lastUsedAt !== undefined && appObj.lastUsedAt !== null) {
      const dt = parseIsoTimestamp(appObj.lastUsedAt, `apps[${i}].lastUsedAt`);
      if (dt.getTime() > maxAllowedFutureMs) {
        throw new AppError(
          400,
          `apps[${i}].lastUsedAt cannot be in the future`,
        );
      }
      lastUsedAtMs = dt.getTime();
    }

    const hourlyEntries: HourlyUsageBucketInput[] = [];
    if (appObj.hourly !== undefined) {
      if (!Array.isArray(appObj.hourly)) {
        throw new AppError(400, `apps[${i}].hourly must be an array`);
      }
      if (appObj.hourly.length > MAX_HOURLY_BUCKETS_PER_APP) {
        throw new AppError(
          400,
          `apps[${i}].hourly cannot exceed ${MAX_HOURLY_BUCKETS_PER_APP} entries`,
        );
      }
      for (let h = 0; h < appObj.hourly.length; h++) {
        const rawBucket = appObj.hourly[h];
        if (
          !rawBucket ||
          typeof rawBucket !== "object" ||
          Array.isArray(rawBucket)
        ) {
          throw new AppError(400, `apps[${i}].hourly[${h}] must be an object`);
        }
        const bucket = rawBucket as Record<string, unknown>;
        const hourStart = parseIsoTimestamp(
          bucket.hourStart,
          `apps[${i}].hourly[${h}].hourStart`,
        );
        const bucketMillis = parseBoundedInteger(
          bucket.foregroundMillis,
          `apps[${i}].hourly[${h}].foregroundMillis`,
          1,
          MAX_FOREGROUND_MILLIS,
        );
        hourlyEntries.push({
          hourStart: hourStart.toISOString(),
          foregroundMillis: bucketMillis,
        });
      }
    }

    const existing = mergedByPackage.get(packageName);
    if (!existing) {
      const hourlyMap = new Map<string, number>();
      for (const b of hourlyEntries) {
        hourlyMap.set(
          b.hourStart,
          (hourlyMap.get(b.hourStart) ?? 0) + b.foregroundMillis,
        );
      }
      mergedByPackage.set(packageName, {
        packageName,
        appName,
        foregroundMillis,
        openCount,
        lastUsedAtMs,
        hourlyMap,
      });
    } else {
      const totalMillis = existing.foregroundMillis + foregroundMillis;
      const totalOpens = existing.openCount + openCount;
      if (totalMillis > MAX_FOREGROUND_MILLIS) {
        throw new AppError(
          400,
          `Merged foregroundMillis for ${packageName} exceeds ${MAX_FOREGROUND_MILLIS}`,
        );
      }
      if (totalOpens > MAX_OPEN_COUNT) {
        throw new AppError(
          400,
          `Merged openCount for ${packageName} exceeds ${MAX_OPEN_COUNT}`,
        );
      }
      existing.foregroundMillis = totalMillis;
      existing.openCount = totalOpens;
      if (
        lastUsedAtMs !== null &&
        (existing.lastUsedAtMs === null || lastUsedAtMs > existing.lastUsedAtMs)
      ) {
        existing.lastUsedAtMs = lastUsedAtMs;
      }
      for (const b of hourlyEntries) {
        existing.hourlyMap.set(
          b.hourStart,
          (existing.hourlyMap.get(b.hourStart) ?? 0) + b.foregroundMillis,
        );
      }
      if (existing.hourlyMap.size > MAX_HOURLY_BUCKETS_PER_APP) {
        throw new AppError(
          400,
          `Merged hourly buckets for ${packageName} exceed ${MAX_HOURLY_BUCKETS_PER_APP}`,
        );
      }
    }
  }

  if (mergedByPackage.size > MAX_APPS_PER_DAY) {
    throw new AppError(
      400,
      `apps cannot exceed ${MAX_APPS_PER_DAY} items per day`,
    );
  }

  const apps: AppUsageEntryInput[] = [...mergedByPackage.values()]
    .map((entry) => ({
      packageName: entry.packageName,
      appName: entry.appName,
      foregroundMillis: entry.foregroundMillis,
      openCount: entry.openCount,
      lastUsedAt:
        entry.lastUsedAtMs !== null
          ? new Date(entry.lastUsedAtMs).toISOString()
          : null,
      hourly: [...entry.hourlyMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([hourStart, foregroundMillis]) => ({
          hourStart,
          foregroundMillis,
        })),
    }))
    .sort((a, b) => b.foregroundMillis - a.foregroundMillis);

  return {
    dutyDate,
    timezone,
    deviceId,
    dutyRanges,
    apps,
  };
}

export function parseSingleDayAppUsageQuery(query: Record<string, unknown>): {
  date: string;
  includeSelf: boolean;
} {
  const date = parseDutyDateQuery(query.date);
  let includeSelf = true;

  if (query.includeSelf !== undefined) {
    if (query.includeSelf === "true" || query.includeSelf === true) {
      includeSelf = true;
    } else if (query.includeSelf === "false" || query.includeSelf === false) {
      includeSelf = false;
    } else {
      throw new AppError(400, "includeSelf must be true or false");
    }
  }

  return { date, includeSelf };
}

export function parseAppUsageHistoryQuery(query: Record<string, unknown>): {
  from: string;
  to: string;
  limit: number;
} {
  const today = getLocalDutyDate();
  const thirtyDaysAgoDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const defaultFrom = getLocalDutyDate(thirtyDaysAgoDate);

  const from =
    query.from !== undefined ? parseDutyDateQuery(query.from) : defaultFrom;
  const to = query.to !== undefined ? parseDutyDateQuery(query.to) : today;

  if (from > to) {
    throw new AppError(400, "'from' date cannot be after 'to' date");
  }

  let limit = 30;
  if (query.limit !== undefined) {
    const parsed = Number(query.limit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      throw new AppError(400, "limit must be an integer between 1 and 100");
    }
    limit = parsed;
  }

  return { from, to, limit };
}

export function parseAdminAppUsageQuery(
  query: Record<string, unknown>,
): AdminAppUsageFilters {
  const filters: AdminAppUsageFilters = { page: 1, limit: 20 };

  if (query.userId !== undefined && query.userId !== "") {
    if (typeof query.userId !== "string" || !query.userId.trim()) {
      throw new AppError(400, "userId must be a non-empty string");
    }
    filters.userId = query.userId.trim();
  }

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

  if (query.page !== undefined) {
    const page = Number(query.page);
    if (!Number.isInteger(page) || page < 1) {
      throw new AppError(400, "page must be an integer >= 1");
    }
    filters.page = page;
  }

  if (query.limit !== undefined) {
    const limit = Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new AppError(400, "limit must be an integer between 1 and 100");
    }
    filters.limit = limit;
  }

  return filters;
}

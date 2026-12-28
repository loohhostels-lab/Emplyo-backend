import { and, desc, eq, gte, inArray, isNull, lte, type SQL } from "drizzle-orm";
import { db } from "../config/db.ts";
import {
  dutyBreaks,
  dutyShifts,
  type BreakType,
  type DutyBreak,
  type DutyShift,
} from "../db/schemas/duty.schema.ts";
import type {
  CurrentDutyState,
  DailyDutySummary,
  DutyHistoryDay,
  DutyHistoryFilters,
  DutyShiftView,
  DutyStatusDashboard,
} from "../models/duty.model.ts";
import { AppError } from "../utils/appError.ts";
import {
  formatHoursMinutes,
  formatTimerDuration,
  getLocalDutyDate,
} from "../utils/dutyValidation.ts";

function diffSeconds(start: Date, end: Date): number {
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));
}

function enrichShift(
  shift: DutyShift,
  breaksForShift: DutyBreak[],
  now: Date,
): DutyShiftView {
  const orderedBreaks = [...breaksForShift].sort(
    (a, b) => a.startTime.getTime() - b.startTime.getTime(),
  );
  const activeBreak = orderedBreaks.find((b) => b.endTime === null) ?? null;

  let liveBreakSeconds = shift.totalBreakSeconds;
  let liveWorkingSeconds = shift.totalWorkingSeconds;

  if (shift.endTime === null) {
    const completedBreaksSum = orderedBreaks
      .filter((b) => b.endTime !== null)
      .reduce((sum, b) => sum + b.durationSeconds, 0);
    const activeBreakSeconds = activeBreak
      ? diffSeconds(activeBreak.startTime, now)
      : 0;
    liveBreakSeconds = completedBreaksSum + activeBreakSeconds;

    const totalElapsed = diffSeconds(shift.startTime, now);
    liveWorkingSeconds = Math.max(0, totalElapsed - liveBreakSeconds);
  }

  return {
    ...shift,
    liveWorkingSeconds,
    liveBreakSeconds,
    workingFormatted: formatHoursMinutes(liveWorkingSeconds),
    breakFormatted: formatHoursMinutes(liveBreakSeconds),
    activeBreak,
    breaks: orderedBreaks,
  };
}

function buildDailySummary(
  dutyDate: string,
  shifts: DutyShiftView[],
): DailyDutySummary {
  const totalWorkingSeconds = shifts.reduce(
    (sum, s) => sum + s.liveWorkingSeconds,
    0,
  );
  const totalBreakSeconds = shifts.reduce(
    (sum, s) => sum + s.liveBreakSeconds,
    0,
  );

  const sortedAsc = [...shifts].sort(
    (a, b) => a.startTime.getTime() - b.startTime.getTime(),
  );
  const firstStartTime = sortedAsc[0]?.startTime.toISOString() ?? null;

  const completedEndTimes = sortedAsc
    .map((s) => s.endTime)
    .filter((t): t is Date => t !== null);
  const lastEndTime =
    completedEndTimes.length > 0
      ? completedEndTimes[completedEndTimes.length - 1]!.toISOString()
      : null;

  return {
    dutyDate,
    attendanceStatus: shifts.length > 0 ? "Present" : "Absent",
    totalWorkingSeconds,
    totalBreakSeconds,
    workingFormatted: formatHoursMinutes(totalWorkingSeconds),
    breakFormatted: formatHoursMinutes(totalBreakSeconds),
    timerFormatted: formatTimerDuration(totalWorkingSeconds),
    shiftsCount: shifts.length,
    firstStartTime,
    lastEndTime,
  };
}

async function fetchBreaksGroupedByShift(
  shiftIds: string[],
): Promise<Map<string, DutyBreak[]>> {
  const grouped = new Map<string, DutyBreak[]>();
  if (shiftIds.length === 0) return grouped;

  const rows = await db
    .select()
    .from(dutyBreaks)
    .where(inArray(dutyBreaks.shiftId, shiftIds));

  for (const row of rows) {
    const list = grouped.get(row.shiftId) ?? [];
    list.push(row);
    grouped.set(row.shiftId, list);
  }
  return grouped;
}

async function findActiveShift(accountId: string): Promise<DutyShift | null> {
  const [shift] = await db
    .select()
    .from(dutyShifts)
    .where(and(eq(dutyShifts.accountId, accountId), isNull(dutyShifts.endTime)))
    .orderBy(desc(dutyShifts.startTime))
    .limit(1);

  return shift ?? null;
}

/**
 * Retrieves real-time duty status, active shift/break timers, and daily breakdown.
 */
export async function getDutyStatus(
  accountId: string,
  dutyDate: string = getLocalDutyDate(),
): Promise<DutyStatusDashboard> {
  const now = new Date();

  const [todayRows, openShift] = await Promise.all([
    db
      .select()
      .from(dutyShifts)
      .where(
        and(eq(dutyShifts.accountId, accountId), eq(dutyShifts.dutyDate, dutyDate)),
      )
      .orderBy(desc(dutyShifts.startTime)),
    findActiveShift(accountId),
  ]);

  const shiftMap = new Map<string, DutyShift>();
  for (const row of todayRows) {
    shiftMap.set(row.id, row);
  }
  if (openShift && !shiftMap.has(openShift.id)) {
    shiftMap.set(openShift.id, openShift);
  }

  const breaksByShift = await fetchBreaksGroupedByShift([...shiftMap.keys()]);
  const todayShifts = todayRows.map((row) =>
    enrichShift(row, breaksByShift.get(row.id) ?? [], now),
  );

  const activeShift = openShift
    ? enrichShift(openShift, breaksByShift.get(openShift.id) ?? [], now)
    : null;

  let dutyStatus: CurrentDutyState = "OFF_DUTY";
  if (activeShift) {
    dutyStatus = activeShift.activeBreak ? "ON_BREAK" : "ON_DUTY";
  }

  const todaySummary = buildDailySummary(dutyDate, todayShifts);

  return {
    dutyStatus,
    isOnDuty: dutyStatus !== "OFF_DUTY",
    isOnBreak: dutyStatus === "ON_BREAK",
    attendanceStatus: todaySummary.attendanceStatus,
    dutyDate,
    serverTime: now.toISOString(),
    activeShift,
    todaySummary,
    todayShifts,
  };
}

/**
 * Duty ON action: initiates an active work duty shift and records start timestamp.
 */
export async function startDuty(
  accountId: string,
  input: { note: string | null },
): Promise<{ shift: DutyShiftView; dashboard: DutyStatusDashboard }> {
  const existing = await findActiveShift(accountId);
  if (existing) {
    throw new AppError(
      409,
      "Duty is already ON. Turn Duty OFF before starting a new shift",
    );
  }

  const now = new Date();
  const dutyDate = getLocalDutyDate(now);

  const [created] = await db
    .insert(dutyShifts)
    .values({
      accountId,
      dutyDate,
      status: "ON_DUTY",
      startTime: now,
      startNote: input.note,
      totalBreakSeconds: 0,
      totalWorkingSeconds: 0,
    })
    .returning();

  if (!created) {
    throw new AppError(500, "Failed to start duty");
  }

  const dashboard = await getDutyStatus(accountId, dutyDate);
  const shift = enrichShift(created, [], now);
  return { shift, dashboard };
}

/**
 * Duty OFF action: closes any open break, calculates net working hours excluding breaks,
 * and marks the active shift as COMPLETED.
 */
export async function stopDuty(
  accountId: string,
  input: { note: string | null },
): Promise<{ shift: DutyShiftView; dashboard: DutyStatusDashboard }> {
  const active = await findActiveShift(accountId);
  if (!active) {
    throw new AppError(400, "No active duty shift to turn OFF");
  }

  const now = new Date();

  // Close any open break automatically when Duty OFF is pressed.
  const openBreaks = await db
    .select()
    .from(dutyBreaks)
    .where(and(eq(dutyBreaks.shiftId, active.id), isNull(dutyBreaks.endTime)));

  for (const openBreak of openBreaks) {
    const duration = diffSeconds(openBreak.startTime, now);
    await db
      .update(dutyBreaks)
      .set({
        endTime: now,
        durationSeconds: duration,
        updatedAt: now,
      })
      .where(eq(dutyBreaks.id, openBreak.id));
  }

  const allBreaks = await db
    .select()
    .from(dutyBreaks)
    .where(eq(dutyBreaks.shiftId, active.id));

  const totalBreakSeconds = allBreaks.reduce(
    (sum, b) => sum + b.durationSeconds,
    0,
  );
  const totalElapsed = diffSeconds(active.startTime, now);
  const totalWorkingSeconds = Math.max(0, totalElapsed - totalBreakSeconds);

  const [updated] = await db
    .update(dutyShifts)
    .set({
      status: "COMPLETED",
      endTime: now,
      endNote: input.note,
      totalBreakSeconds,
      totalWorkingSeconds,
      updatedAt: now,
    })
    .where(eq(dutyShifts.id, active.id))
    .returning();

  if (!updated) {
    throw new AppError(500, "Failed to stop duty");
  }

  const dashboard = await getDutyStatus(accountId, updated.dutyDate);
  const shift = enrichShift(updated, allBreaks, now);
  return { shift, dashboard };
}

/**
 * Starts a manual or automated break on the user's currently active duty shift.
 */
export async function startBreak(
  accountId: string,
  input: { breakType: BreakType; reason: string | null },
): Promise<{
  breakRecord: DutyBreak;
  shift: DutyShiftView;
  dashboard: DutyStatusDashboard;
}> {
  const active = await findActiveShift(accountId);
  if (!active) {
    throw new AppError(400, "Duty must be ON before starting a break");
  }

  const [openBreak] = await db
    .select()
    .from(dutyBreaks)
    .where(and(eq(dutyBreaks.shiftId, active.id), isNull(dutyBreaks.endTime)))
    .limit(1);

  if (openBreak) {
    throw new AppError(409, "A break is already active for this shift");
  }

  const now = new Date();
  const [breakRecord] = await db
    .insert(dutyBreaks)
    .values({
      shiftId: active.id,
      accountId,
      breakType: input.breakType,
      reason: input.reason,
      startTime: now,
      durationSeconds: 0,
    })
    .returning();

  if (!breakRecord) {
    throw new AppError(500, "Failed to start break");
  }

  const [updatedShift] = await db
    .update(dutyShifts)
    .set({ status: "ON_BREAK", updatedAt: now })
    .where(eq(dutyShifts.id, active.id))
    .returning();

  const allBreaks = await db
    .select()
    .from(dutyBreaks)
    .where(eq(dutyBreaks.shiftId, active.id));

  const dashboard = await getDutyStatus(accountId, active.dutyDate);
  const shift = enrichShift(updatedShift ?? active, allBreaks, now);

  return { breakRecord, shift, dashboard };
}

/**
 * Ends the currently active break and resumes active working duty.
 */
export async function endBreak(accountId: string): Promise<{
  breakRecord: DutyBreak;
  shift: DutyShiftView;
  dashboard: DutyStatusDashboard;
}> {
  const active = await findActiveShift(accountId);
  if (!active) {
    throw new AppError(400, "No active duty shift found");
  }

  const [openBreak] = await db
    .select()
    .from(dutyBreaks)
    .where(and(eq(dutyBreaks.shiftId, active.id), isNull(dutyBreaks.endTime)))
    .limit(1);

  if (!openBreak) {
    throw new AppError(400, "No active break to end");
  }

  const now = new Date();
  const durationSeconds = diffSeconds(openBreak.startTime, now);

  const [closedBreak] = await db
    .update(dutyBreaks)
    .set({
      endTime: now,
      durationSeconds,
      updatedAt: now,
    })
    .where(eq(dutyBreaks.id, openBreak.id))
    .returning();

  const allBreaks = await db
    .select()
    .from(dutyBreaks)
    .where(eq(dutyBreaks.shiftId, active.id));

  const totalBreakSeconds = allBreaks
    .filter((b) => b.endTime !== null)
    .reduce((sum, b) => sum + b.durationSeconds, 0);

  const [updatedShift] = await db
    .update(dutyShifts)
    .set({
      status: "ON_DUTY",
      totalBreakSeconds,
      updatedAt: now,
    })
    .where(eq(dutyShifts.id, active.id))
    .returning();

  const dashboard = await getDutyStatus(accountId, active.dutyDate);
  const shift = enrichShift(updatedShift ?? active, allBreaks, now);

  return {
    breakRecord: closedBreak ?? openBreak,
    shift,
    dashboard,
  };
}

/**
 * Logs a completed break interval (manual or automated) and recalculates shift break/work totals.
 */
export async function logCompletedBreak(
  accountId: string,
  input: {
    shiftId: string | null;
    breakType: BreakType;
    reason: string | null;
    startTime: Date;
    endTime: Date;
  },
): Promise<{
  breakRecord: DutyBreak;
  shift: DutyShiftView;
  dashboard: DutyStatusDashboard;
}> {
  let targetShift: DutyShift | null = null;

  if (input.shiftId) {
    const [found] = await db
      .select()
      .from(dutyShifts)
      .where(
        and(eq(dutyShifts.id, input.shiftId), eq(dutyShifts.accountId, accountId)),
      );
    targetShift = found ?? null;
  } else {
    targetShift = await findActiveShift(accountId);
  }

  if (!targetShift) {
    throw new AppError(404, "Target duty shift not found");
  }

  const now = new Date();
  if (input.startTime < targetShift.startTime) {
    throw new AppError(
      400,
      "Break startTime cannot be earlier than the shift startTime",
    );
  }
  const upperBound = targetShift.endTime ?? now;
  if (input.endTime > upperBound) {
    throw new AppError(
      400,
      "Break endTime cannot exceed the shift end time or current server time",
    );
  }

  const existingBreaks = await db
    .select()
    .from(dutyBreaks)
    .where(eq(dutyBreaks.shiftId, targetShift.id));

  const hasOverlap = existingBreaks.some((existing) => {
    const existingEnd = existing.endTime ?? now;
    return input.startTime < existingEnd && input.endTime > existing.startTime;
  });

  if (hasOverlap) {
    throw new AppError(
      409,
      "Break interval overlaps with an existing break in this shift",
    );
  }

  const durationSeconds = diffSeconds(input.startTime, input.endTime);

  const [breakRecord] = await db
    .insert(dutyBreaks)
    .values({
      shiftId: targetShift.id,
      accountId,
      breakType: input.breakType,
      reason: input.reason,
      startTime: input.startTime,
      endTime: input.endTime,
      durationSeconds,
    })
    .returning();

  if (!breakRecord) {
    throw new AppError(500, "Failed to log break");
  }

  const allBreaks = [...existingBreaks, breakRecord];
  const totalBreakSeconds = allBreaks
    .filter((b) => b.endTime !== null)
    .reduce((sum, b) => sum + b.durationSeconds, 0);

  const totalWorkingSeconds =
    targetShift.endTime !== null
      ? Math.max(
          0,
          diffSeconds(targetShift.startTime, targetShift.endTime) -
            totalBreakSeconds,
        )
      : targetShift.totalWorkingSeconds;

  const [updatedShift] = await db
    .update(dutyShifts)
    .set({
      totalBreakSeconds,
      totalWorkingSeconds,
      updatedAt: now,
    })
    .where(eq(dutyShifts.id, targetShift.id))
    .returning();

  const dashboard = await getDutyStatus(accountId, targetShift.dutyDate);
  const shift = enrichShift(updatedShift ?? targetShift, allBreaks, now);

  return { breakRecord, shift, dashboard };
}

/**
 * Retrieves daily duty history with shifts, break logs, and cumulative daily durations.
 */
export async function getDutyHistory(
  accountId: string,
  filters: DutyHistoryFilters,
): Promise<{
  count: number;
  dailySummaries: DutyHistoryDay[];
  shifts: DutyShiftView[];
}> {
  const now = new Date();
  const conditions: SQL[] = [eq(dutyShifts.accountId, accountId)];

  if (filters.date) {
    conditions.push(eq(dutyShifts.dutyDate, filters.date));
  }
  if (filters.from) {
    conditions.push(gte(dutyShifts.dutyDate, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(dutyShifts.dutyDate, filters.to));
  }

  const shiftRows = await db
    .select()
    .from(dutyShifts)
    .where(and(...conditions))
    .orderBy(desc(dutyShifts.dutyDate), desc(dutyShifts.startTime))
    .limit(filters.limit);

  const breaksByShift = await fetchBreaksGroupedByShift(
    shiftRows.map((s) => s.id),
  );
  const shifts = shiftRows.map((row) =>
    enrichShift(row, breaksByShift.get(row.id) ?? [], now),
  );

  const groupedByDate = new Map<string, DutyShiftView[]>();
  for (const shift of shifts) {
    const list = groupedByDate.get(shift.dutyDate) ?? [];
    list.push(shift);
    groupedByDate.set(shift.dutyDate, list);
  }

  const dailySummaries: DutyHistoryDay[] = [...groupedByDate.entries()].map(
    ([dutyDate, dayShifts]) => ({
      ...buildDailySummary(dutyDate, dayShifts),
      shifts: dayShifts,
    }),
  );

  return {
    count: shifts.length,
    dailySummaries,
    shifts,
  };
}

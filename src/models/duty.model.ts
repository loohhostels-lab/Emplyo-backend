import type {
  BreakType,
  DutyBreak,
  DutyShift,
  DutyShiftStatus,
} from "../db/schemas/duty.schema.ts";

export {
  type BreakType,
  type DutyBreak,
  type DutyShift,
  type DutyShiftStatus,
};

export type CurrentDutyState = "ON_DUTY" | "ON_BREAK" | "OFF_DUTY";
export type AttendanceState = "Present" | "Absent";

export interface DutyShiftView extends DutyShift {
  liveWorkingSeconds: number;
  liveBreakSeconds: number;
  workingFormatted: string;
  breakFormatted: string;
  activeBreak: DutyBreak | null;
  breaks: DutyBreak[];
}

export interface DailyDutySummary {
  dutyDate: string;
  attendanceStatus: AttendanceState;
  totalWorkingSeconds: number;
  totalBreakSeconds: number;
  workingFormatted: string;
  breakFormatted: string;
  timerFormatted: string;
  shiftsCount: number;
  firstStartTime: string | null;
  lastEndTime: string | null;
}

export interface DutyStatusDashboard {
  dutyStatus: CurrentDutyState;
  isOnDuty: boolean;
  isOnBreak: boolean;
  attendanceStatus: AttendanceState;
  dutyDate: string;
  serverTime: string;
  activeShift: DutyShiftView | null;
  todaySummary: DailyDutySummary;
  todayShifts: DutyShiftView[];
}

export interface DutyHistoryDay extends DailyDutySummary {
  shifts: DutyShiftView[];
}

export interface DutyHistoryFilters {
  date?: string;
  from?: string;
  to?: string;
  limit: number;
}

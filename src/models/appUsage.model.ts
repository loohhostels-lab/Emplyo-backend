import type { DutyTimeRange } from "../db/schemas/appUsage.schema.ts";

export interface HourlyUsageBucketInput {
  hourStart: string;
  foregroundMillis: number;
}

export interface AppUsageEntryInput {
  packageName: string;
  appName: string;
  foregroundMillis: number;
  openCount: number;
  lastUsedAt: string | null;
  hourly: HourlyUsageBucketInput[];
}

export interface SyncAppUsageInput {
  dutyDate: string;
  timezone: string | null;
  deviceId: string | null;
  dutyRanges: DutyTimeRange[];
  apps: AppUsageEntryInput[];
}

export interface AppUsageHourlyView {
  hourStart: string;
  foregroundMillis: number;
}

export interface AppUsageItemView {
  packageName: string;
  appName: string;
  foregroundMillis: number;
  openCount: number;
  lastUsedAt: string | null;
  isWorkApp: boolean;
  sharePercent: number;
  hourly: AppUsageHourlyView[];
}

export interface DailyAppUsageSyncSummary {
  id: string;
  dutyDate: string;
  timezone: string | null;
  totalDutySeconds: number;
  totalForegroundMillis: number;
  totalOtherForegroundMillis: number;
  totalAppsCount: number;
  totalOpenCount: number;
  syncedAt: string;
}

export interface DailyAppUsageDetail {
  id: string | null;
  dutyDate: string;
  timezone: string | null;
  deviceId: string | null;
  dutyRanges: DutyTimeRange[];
  totalDutySeconds: number;
  totalForegroundMillis: number;
  totalOtherForegroundMillis: number;
  totalAppsCount: number;
  totalOpenCount: number;
  syncedAt: string | null;
  apps: AppUsageItemView[];
}

export interface AppUsageTopAppView {
  packageName: string;
  appName: string;
  foregroundMillis: number;
  isWorkApp: boolean;
}

export interface AppUsageHistorySummary {
  dutyDate: string;
  totalDutySeconds: number;
  totalForegroundMillis: number;
  totalOtherForegroundMillis: number;
  totalAppsCount: number;
  totalOpenCount: number;
  topApps: AppUsageTopAppView[];
  syncedAt: string;
}

export interface AdminAppUsageFilters {
  userId?: string;
  date?: string;
  from?: string;
  to?: string;
  page: number;
  limit: number;
}

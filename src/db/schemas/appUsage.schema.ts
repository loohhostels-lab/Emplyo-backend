import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { accounts } from "./account.schema.ts";

export interface DutyTimeRange {
  shiftId?: string | null;
  startTime: string;
  endTime: string;
}

/**
 * Daily on-duty app usage summary per `(userId, dutyDate)`.
 */
export const dailyAppUsage = pgTable(
  "daily_app_usage",
  {
    id: text("id")
      .primaryKey()
      .default(sql`gen_random_uuid()::text`),
    userId: text("user_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    dutyDate: date("duty_date", { mode: "string" }).notNull(),
    timezone: text("timezone"),
    deviceId: text("device_id"),
    dutyRanges: jsonb("duty_ranges")
      .$type<DutyTimeRange[]>()
      .notNull()
      .default([]),
    totalDutySeconds: integer("total_duty_seconds").notNull().default(0),
    totalForegroundMillis: bigint("total_foreground_millis", { mode: "number" })
      .notNull()
      .default(0),
    totalOtherForegroundMillis: bigint("total_other_foreground_millis", {
      mode: "number",
    })
      .notNull()
      .default(0),
    totalAppsCount: integer("total_apps_count").notNull().default(0),
    totalOpenCount: integer("total_open_count").notNull().default(0),
    syncedAt: timestamp("synced_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("daily_app_usage_user_date_uidx").on(
      table.userId,
      table.dutyDate,
    ),
    index("daily_app_usage_user_date_desc_idx").on(
      table.userId,
      table.dutyDate,
    ),
    index("daily_app_usage_date_user_idx").on(table.dutyDate, table.userId),
  ],
);

/**
 * Per-app usage breakdown for a `daily_app_usage` record.
 */
export const dailyAppUsageItems = pgTable(
  "daily_app_usage_items",
  {
    id: text("id")
      .primaryKey()
      .default(sql`gen_random_uuid()::text`),
    dailyAppUsageId: text("daily_app_usage_id")
      .notNull()
      .references(() => dailyAppUsage.id, { onDelete: "cascade" }),
    packageName: text("package_name").notNull(),
    appName: text("app_name").notNull(),
    foregroundMillis: bigint("foreground_millis", { mode: "number" }).notNull(),
    openCount: integer("open_count").notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    isWorkApp: boolean("is_work_app").notNull().default(false),
  },
  (table) => [
    uniqueIndex("daily_app_usage_items_usage_pkg_uidx").on(
      table.dailyAppUsageId,
      table.packageName,
    ),
  ],
);

/**
 * Per-hour foreground usage buckets for each `daily_app_usage_items` row.
 */
export const dailyAppUsageHourly = pgTable(
  "daily_app_usage_hourly",
  {
    id: text("id")
      .primaryKey()
      .default(sql`gen_random_uuid()::text`),
    appUsageItemId: text("app_usage_item_id")
      .notNull()
      .references(() => dailyAppUsageItems.id, { onDelete: "cascade" }),
    hourStart: timestamp("hour_start", { withTimezone: true }).notNull(),
    foregroundMillis: bigint("foreground_millis", { mode: "number" }).notNull(),
  },
  (table) => [
    uniqueIndex("daily_app_usage_hourly_item_hour_uidx").on(
      table.appUsageItemId,
      table.hourStart,
    ),
  ],
);

export type DailyAppUsageRow = typeof dailyAppUsage.$inferSelect;
export type DailyAppUsageItemRow = typeof dailyAppUsageItems.$inferSelect;
export type DailyAppUsageHourlyRow = typeof dailyAppUsageHourly.$inferSelect;

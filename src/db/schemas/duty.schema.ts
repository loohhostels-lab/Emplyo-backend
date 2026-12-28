import { sql } from "drizzle-orm";
import {
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { accounts } from "./account.schema.ts";

export const DUTY_SHIFT_STATUSES = [
  "ON_DUTY",
  "ON_BREAK",
  "COMPLETED",
] as const;

export const BREAK_TYPES = ["MANUAL", "AUTO"] as const;

export type DutyShiftStatus = (typeof DUTY_SHIFT_STATUSES)[number];
export type BreakType = (typeof BREAK_TYPES)[number];

/**
 * Drizzle PostgreSQL schema for employee duty shifts (`duty_shifts`).
 */
export const dutyShifts = pgTable(
  "duty_shifts",
  {
    id: text("id")
      .primaryKey()
      .default(sql`gen_random_uuid()::text`),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    dutyDate: date("duty_date", { mode: "string" }).notNull(),
    status: text("status")
      .$type<DutyShiftStatus>()
      .notNull()
      .default("ON_DUTY"),
    startTime: timestamp("start_time", { withTimezone: true })
      .notNull()
      .defaultNow(),
    endTime: timestamp("end_time", { withTimezone: true }),
    totalBreakSeconds: integer("total_break_seconds").notNull().default(0),
    totalWorkingSeconds: integer("total_working_seconds").notNull().default(0),
    startNote: text("start_note"),
    endNote: text("end_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("duty_shifts_account_date_idx").on(table.accountId, table.dutyDate),
    index("duty_shifts_account_status_idx").on(table.accountId, table.status),
  ],
);

/**
 * Drizzle PostgreSQL schema for manual & automated break logs (`duty_breaks`).
 */
export const dutyBreaks = pgTable(
  "duty_breaks",
  {
    id: text("id")
      .primaryKey()
      .default(sql`gen_random_uuid()::text`),
    shiftId: text("shift_id")
      .notNull()
      .references(() => dutyShifts.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    breakType: text("break_type").$type<BreakType>().notNull().default("MANUAL"),
    reason: text("reason"),
    startTime: timestamp("start_time", { withTimezone: true })
      .notNull()
      .defaultNow(),
    endTime: timestamp("end_time", { withTimezone: true }),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("duty_breaks_shift_idx").on(table.shiftId),
    index("duty_breaks_account_start_idx").on(table.accountId, table.startTime),
  ],
);

export type DutyShift = typeof dutyShifts.$inferSelect;
export type NewDutyShift = typeof dutyShifts.$inferInsert;
export type DutyBreak = typeof dutyBreaks.$inferSelect;
export type NewDutyBreak = typeof dutyBreaks.$inferInsert;

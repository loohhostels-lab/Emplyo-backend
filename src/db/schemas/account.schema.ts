import { sql } from "drizzle-orm";
import { date, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const DEPARTMENTS = [
  "Operations",
  "Sales & Marketing",
  "Human Resources",
  "Customer Support",
  "Digital Marketing",
] as const;

export const EMPLOYMENT_TYPES = [
  "Full-Time",
  "Part-Time",
  "Field Staff",
  "Remote",
] as const;

export type Department = (typeof DEPARTMENTS)[number];
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

/**
 * Drizzle PostgreSQL schema for the `accounts` table in Neon DB.
 */
export const accounts = pgTable("accounts", {
  id: text("id")
    .primaryKey()
    .default(sql`gen_random_uuid()::text`),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  number: text("number").notNull().unique(),
  gender: text("gender").notNull(),
  dateOfBirth: date("date_of_birth", { mode: "string" }).notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  workLocation: text("work_location").notNull(),
  emergencyContact: text("emergency_contact"),
  employeeId: text("employee_id").unique(),
  department: text("department").$type<Department>().notNull(),
  designation: text("designation").notNull(),
  joiningDate: date("joining_date", { mode: "string" }).notNull(),
  employmentType: text("employment_type").$type<EmploymentType>().notNull(),
  profileImage: text("profile_image"),
  activeSessionId: text("active_session_id"),
  refreshTokenHash: text("refresh_token_hash"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type AccountRow = typeof accounts.$inferSelect;
export type Account = Omit<
  AccountRow,
  "activeSessionId" | "refreshTokenHash"
>;
export type NewAccount = typeof accounts.$inferInsert;

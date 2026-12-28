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

export const ACCOUNT_ROLES = ["EMPLOYEE", "MANAGER", "ADMIN"] as const;

export type Department = (typeof DEPARTMENTS)[number];
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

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
  role: text("role").$type<AccountRole>().notNull().default("EMPLOYEE"),
  joiningDate: date("joining_date", { mode: "string" }).notNull(),
  employmentType: text("employment_type").$type<EmploymentType>().notNull(),
  profileImage: text("profile_image"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;

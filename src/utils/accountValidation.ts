import {
  ACCOUNT_ROLES,
  DEPARTMENTS,
  EMPLOYMENT_TYPES,
  type AccountListFilters,
  type AccountRole,
  type CreateAccountInput,
  type Department,
  type EmploymentType,
  type UpdateAccountInput,
} from "../models/account.model.ts";
import { AppError } from "./appError.ts";
import { normalizePhoneNumber } from "./phone.ts";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function asTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isValidIsoDate(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normalizeDepartment(value: unknown): Department | null {
  const raw = asTrimmedString(value);
  if (!raw) return null;
  if (raw === "Operation") return "Operations";
  return DEPARTMENTS.includes(raw as Department) ? (raw as Department) : null;
}

function normalizeEmploymentType(value: unknown): EmploymentType | null {
  const raw = asTrimmedString(value);
  if (!raw) return null;
  return EMPLOYMENT_TYPES.includes(raw as EmploymentType)
    ? (raw as EmploymentType)
    : null;
}

function parseOptionalNullableString(
  body: Record<string, unknown>,
  key: string,
  errors: Record<string, string>,
): string | null | undefined {
  if (!(key in body)) return undefined;
  const value = body[key];
  if (value === null || value === "") return null;
  const trimmed = asTrimmedString(value);
  if (!trimmed) {
    errors[key] = `${key} must be a non-empty string or null`;
    return undefined;
  }
  return trimmed;
}

interface ParsedFields {
  data: Partial<CreateAccountInput>;
  errors: Record<string, string>;
}

/**
 * Validates and normalizes account payload fields for both create and partial update flows.
 */
function parseAccountFields(
  rawBody: unknown,
  requireAll: boolean,
): ParsedFields {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    throw new AppError(400, "Request body must be a JSON object");
  }

  const body = rawBody as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const data: Partial<CreateAccountInput> = {};

  const requiredStrings: Array<
    keyof Pick<
      CreateAccountInput,
      "name" | "gender" | "address" | "city" | "workLocation"
    >
  > = ["name", "gender", "address", "city", "workLocation"];

  for (const field of requiredStrings) {
    if (field in body || requireAll) {
      const value = asTrimmedString(body[field]);
      if (!value) {
        errors[field] = `${field} is required`;
      } else {
        data[field] = value;
      }
    }
  }

  if ("number" in body || requireAll) {
    const normalized = normalizePhoneNumber(body.number);
    if (!normalized) {
      errors.number =
        "A valid phone number is required (e.g. 9876543210 or +91-9876543210)";
    } else {
      data.number = normalized;
    }
  }

  // Support either `designation` or `role` to match "Designation/ Role"
  if ("designation" in body || "role" in body || requireAll) {
    const rawRole = asTrimmedString(body.role);
    const isAccountRoleValue =
      rawRole !== null && ACCOUNT_ROLES.includes(rawRole as AccountRole);

    const designationValue = asTrimmedString(
      body.designation ?? (isAccountRoleValue ? undefined : body.role),
    );
    if (!designationValue && ("designation" in body || requireAll)) {
      errors.designation = "designation is required";
    } else if (designationValue) {
      data.designation = designationValue;
    }

    if ("role" in body && isAccountRoleValue) {
      data.role = rawRole as AccountRole;
    }
  }

  if ("email" in body || requireAll) {
    const value = asTrimmedString(body.email)?.toLowerCase() ?? null;
    if (!value || !EMAIL_REGEX.test(value)) {
      errors.email = "A valid email address is required";
    } else {
      data.email = value;
    }
  }

  for (const dateField of ["dateOfBirth", "joiningDate"] as const) {
    if (dateField in body || requireAll) {
      const value = asTrimmedString(body[dateField]);
      if (!value || !isValidIsoDate(value)) {
        errors[dateField] = `${dateField} must be a valid YYYY-MM-DD date`;
      } else {
        data[dateField] = value;
      }
    }
  }

  if ("department" in body || requireAll) {
    const value = normalizeDepartment(body.department);
    if (!value) {
      errors.department = `department must be one of: ${DEPARTMENTS.join(", ")}`;
    } else {
      data.department = value;
    }
  }

  if ("employmentType" in body || requireAll) {
    const value = normalizeEmploymentType(body.employmentType);
    if (!value) {
      errors.employmentType = `employmentType must be one of: ${EMPLOYMENT_TYPES.join(", ")}`;
    } else {
      data.employmentType = value;
    }
  }

  for (const optionalField of [
    "emergencyContact",
    "employeeId",
    "profileImage",
  ] as const) {
    const parsed = parseOptionalNullableString(body, optionalField, errors);
    if (parsed !== undefined) {
      data[optionalField] = parsed;
    }
  }

  return { data, errors };
}

/**
 * Validates request body for creating a new account.
 */
export function validateCreateAccount(rawBody: unknown): CreateAccountInput {
  const { data, errors } = parseAccountFields(rawBody, true);
  if (Object.keys(errors).length > 0) {
    throw new AppError(400, "Validation failed", errors);
  }

  return {
    name: data.name!,
    email: data.email!,
    number: data.number!,
    gender: data.gender!,
    dateOfBirth: data.dateOfBirth!,
    address: data.address!,
    city: data.city!,
    workLocation: data.workLocation!,
    emergencyContact: data.emergencyContact ?? null,
    employeeId: data.employeeId ?? null,
    department: data.department!,
    designation: data.designation!,
    ...(data.role ? { role: data.role } : {}),
    joiningDate: data.joiningDate!,
    employmentType: data.employmentType!,
    profileImage: data.profileImage ?? null,
  };
}

/**
 * Validates request body for updating an existing account.
 */
export function validateUpdateAccount(rawBody: unknown): UpdateAccountInput {
  const { data, errors } = parseAccountFields(rawBody, false);
  if (Object.keys(errors).length > 0) {
    throw new AppError(400, "Validation failed", errors);
  }
  if (Object.keys(data).length === 0) {
    throw new AppError(400, "At least one valid field is required to update");
  }
  return data;
}

/**
 * Validates non-empty string `:id` route parameter.
 */
export function parseAccountId(rawId: unknown): string {
  const id = asTrimmedString(rawId);
  if (!id) {
    throw new AppError(400, "Invalid account id");
  }
  return id;
}

/**
 * Parses optional query filters for listing accounts.
 */
export function parseAccountFilters(
  query: Record<string, unknown>,
): AccountListFilters {
  const filters: AccountListFilters = {};

  if (query.department !== undefined) {
    const department = normalizeDepartment(query.department);
    if (!department) {
      throw new AppError(
        400,
        `Invalid department filter. Must be one of: ${DEPARTMENTS.join(", ")}`,
      );
    }
    filters.department = department;
  }

  if (query.employmentType !== undefined) {
    const employmentType = normalizeEmploymentType(query.employmentType);
    if (!employmentType) {
      throw new AppError(
        400,
        `Invalid employmentType filter. Must be one of: ${EMPLOYMENT_TYPES.join(", ")}`,
      );
    }
    filters.employmentType = employmentType;
  }

  const search = asTrimmedString(query.search);
  if (search) {
    filters.search = search;
  }

  return filters;
}

import { AppError } from "./appError.ts";

/**
 * Normalizes phone numbers across formats such as:
 * - `+91-9876543210`
 * - `+91 98765 43210`
 * - `919876543210`
 * - `09876543210`
 * - `9876543210`
 * into canonical E.164-like form (`+919876543210`), while preserving explicit
 * international prefixes like `+14155552671`.
 */
export function normalizePhoneNumber(rawValue: unknown): string | null {
  if (typeof rawValue !== "string") return null;

  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const hasPlusPrefix = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");

  if (digits.length < 10 || digits.length > 15) {
    return null;
  }

  // 10-digit local number (e.g. 9876543210) -> default +91 prefix
  if (!hasPlusPrefix && digits.length === 10) {
    return `+91${digits}`;
  }

  // 11-digit number with leading 0 (e.g. 09876543210) -> +91 + 10 digits
  if (!hasPlusPrefix && digits.length === 11 && digits.startsWith("0")) {
    return `+91${digits.slice(1)}`;
  }

  // 12-digit number starting with 91 (e.g. 919876543210) -> +91 + 10 digits
  if (!hasPlusPrefix && digits.length === 12 && digits.startsWith("91")) {
    return `+${digits}`;
  }

  if (hasPlusPrefix) {
    return `+${digits}`;
  }

  return `+${digits}`;
}

/**
 * Parses and normalizes a required `number` field, throwing a 400 validation error if invalid.
 */
export function requireNormalizedPhoneNumber(rawValue: unknown): string {
  const normalized = normalizePhoneNumber(rawValue);
  if (!normalized) {
    throw new AppError(400, "Validation failed", {
      number:
        "A valid phone number is required (e.g. 9876543210 or +91-9876543210)",
    });
  }
  return normalized;
}

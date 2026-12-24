# Frontend Integration Guide (AI Handoff Spec)

Use this document as the complete backend contract for implementing the Emplyo frontend (React, Next.js, React Native, Flutter, etc.) without needing to inspect backend source code.

## 1. Base URLs & Live Specs

- **Production Base URL:** `https://emplyo-backend-t4fb.onrender.com`
- **Local Development URL:** `http://localhost:3000`
- **Interactive API Docs (Scalar UI):** `https://emplyo-backend-t4fb.onrender.com/docs`
- **Machine-Readable OpenAPI 3.1 Spec:** `https://emplyo-backend-t4fb.onrender.com/openapi.json`

> **Render Free-Tier Note:** The first request after ~15 minutes of inactivity may take 15–30 seconds while the server wakes up. Configure HTTP client timeout to at least `35000ms` (35s) and show a loading state.

---

## 2. TypeScript Types & Constants (Copy-Paste Ready)

```ts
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

export interface Account {
  id: string;
  name: string;
  email: string;
  number: string; // Normalized E.164 format, e.g. "+919876543210"
  gender: string;
  dateOfBirth: string; // "YYYY-MM-DD"
  address: string;
  city: string;
  workLocation: string;
  emergencyContact: string | null;
  employeeId: string | null;
  department: Department;
  designation: string;
  joiningDate: string; // "YYYY-MM-DD"
  employmentType: EmploymentType;
  profileImage: string | null;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface CreateAccountPayload {
  name: string;
  email: string;
  number: string; // Accepts "9876543210", "+91-9876543210", "09876543210", etc.
  gender: string;
  dateOfBirth: string; // "YYYY-MM-DD"
  address: string;
  city: string;
  workLocation: string;
  emergencyContact?: string | null;
  employeeId?: string | null;
  department: Department;
  designation: string; // `role` is also accepted as an alias
  joiningDate: string; // "YYYY-MM-DD"
  employmentType: EmploymentType;
  profileImage?: string | null;
  deviceInfo?: string; // Optional, e.g. "iPhone 15 / Web Chrome"
}

export type UpdateAccountPayload = Partial<CreateAccountPayload>;

export interface AuthSessionData {
  account: Account;
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: string; // Default "15m"
}

export interface ApiErrorResponse {
  status: "error";
  message: string;
  details?: Record<string, string>;
}
```

---

## 3. Recommended Onboarding & Login Flow

Phone numbers can be typed by the user in any common format (`9876543210`, `+91-9876543210`, `+91 98765 43210`, `09876543210`, `919876543210`). The backend normalizes them to `+919876543210`.

1. **User enters phone `number`** on the phone entry screen.
2. Call **`POST /api/v1/auth/check-number`** with `{ number }`.
   - If `data.registered === true`:
     - Call **`POST /api/v1/auth/login`** with `{ number, deviceInfo }`.
     - Save `accessToken`, `refreshToken`, and `account`.
     - Redirect to authenticated app home/dashboard.
   - If `data.registered === false`:
     - Route user to the **Create Account** form (pre-filling `number`).
     - On submit, call **`POST /api/v1/create-account`** with `CreateAccountPayload`.
     - Save `accessToken`, `refreshToken`, and `account` from the `201` response.
     - Redirect to authenticated app home/dashboard.

*(Alternative shortcut: `POST /api/v1/auth/login` also accepts full `CreateAccountPayload` when the number is unregistered, returning `201` with `AuthSessionData`.)*

---

## 4. Token Management & Single-Device Auto-Logout Rules

- **Token Lifetimes:**
  - `accessToken`: **15 minutes** (`15m`)
  - `refreshToken`: **30 days** (`30d`, rotated on every refresh)
- **Protected Requests:** Attach header:
  ```http
  Authorization: Bearer <accessToken>
  ```
- **Single-Device Session Enforcement:**
  - Only **one device session** is active per user at a time (stored in backend `user_sessions` table).
  - If the same user logs in on a **second phone/browser**, the first device's session is immediately revoked in the database.
- **How Frontend Must Handle `401 Unauthorized`:**
  1. Inspect `error.message` (if available):
     - If `message` indicates revocation/logout (e.g. `"Session expired: logged in on another device"`, `"Session logged out. Please login again"`, `"Session not found. Please login again"`):
       - **Do NOT retry or refresh.**
       - Immediately clear `accessToken`, `refreshToken`, and `account` from storage, show a toast/alert (`"You were logged out because your account logged in on another device"`), and redirect to the Login screen.
     - If `message` indicates token expiry (`"Invalid or expired authentication token"` or `"Session expired. Please login again"`):
       - Use a **single-flight promise lock** (so multiple parallel `401` calls only trigger one refresh call) and call **`POST /api/v1/auth/refresh`** with `{ refreshToken }`.
       - **If refresh succeeds (`200`):** Save the new `accessToken` **and** rotated `refreshToken`, then retry the original failed request with the new `accessToken`.
       - **If refresh fails (`401`):** Clear stored tokens & user state, show the error message, and redirect to the Login screen.

---

## 5. Complete Endpoint Reference

All request/response bodies use `Content-Type: application/json`.

### Public Endpoints (No Bearer Token)

| Method | Path | Body | Success Response |
| --- | --- | --- | --- |
| `GET` | `/health` | — | `200`: `{ status: "ok", database: "connected", uptime, timestamp }` |
| `POST` | `/api/v1/auth/check-number` | `{ number: string }` | `200`: `{ status: "ok", data: { number, registered: boolean } }` |
| `POST` | `/api/v1/auth/login` | `{ number: string, deviceInfo?: string }` | `200`: `{ status: "ok", message, data: AuthSessionData }` (`404` if unregistered & only number sent) |
| `POST` | `/api/v1/auth/refresh` | `{ refreshToken: string, deviceInfo?: string }` | `200`: `{ status: "ok", message, data: AuthSessionData }` |
| `POST` | `/api/v1/create-account` | `CreateAccountPayload` | `201`: `{ status: "ok", message, data: AuthSessionData }` (`409` if duplicate `email`, `number`, or `employeeId`) |

### Protected Endpoints (`Authorization: Bearer <accessToken>`)

| Method | Path | Query / Body | Success Response |
| --- | --- | --- | --- |
| `GET` | `/api/v1/auth/me` | — | `200`: `{ status: "ok", data: Account }` |
| `POST` | `/api/v1/auth/logout` | — | `200`: `{ status: "ok", message: "Logged out successfully" }` |
| `GET` | `/api/v1/accounts` | Query: `?department=&employmentType=&search=` | `200`: `{ status: "ok", count: number, data: Account[] }` |
| `GET` | `/api/v1/accounts/:id` | — | `200`: `{ status: "ok", data: Account }` |
| `PUT` / `PATCH` | `/api/v1/update-account/:id` | `UpdateAccountPayload` | `200`: `{ status: "ok", message, data: Account }` |
| `DELETE` | `/api/v1/delete-account/:id` | — | `200`: `{ status: "ok", message, data: { id: string } }` |

### Validation Error Shape (`400 Bad Request`)

```json
{
  "status": "error",
  "message": "Validation failed",
  "details": {
    "email": "A valid email address is required",
    "department": "department must be one of: Operations, Sales & Marketing, Human Resources, Customer Support, Digital Marketing"
  }
}
```

Use `details[fieldName]` directly to display field-level form validation errors in the UI.

---

## 6. Copy-Paste Prompt for Frontend AI

Paste this prompt along with this file (or URL `https://github.com/loohhostels-lab/Emplyo-backend/blob/main/docs/frontend-integration-guide.md`) into your frontend AI:

> Implement the complete authentication and employee account management integration for this frontend using the attached backend spec (`docs/frontend-integration-guide.md`).
>
> Requirements:
> 1. Configure API client with base URL `https://emplyo-backend-t4fb.onrender.com` (via env var `VITE_API_URL` / `NEXT_PUBLIC_API_URL` / `EXPO_PUBLIC_API_URL` depending on framework) and `35s` timeout.
> 2. Create typed API service + TypeScript models matching `Account`, `CreateAccountPayload`, `UpdateAccountPayload`, `DEPARTMENTS`, and `EMPLOYMENT_TYPES`.
> 3. Implement phone-number onboarding flow:
>    - Screen 1: Phone number input -> call `POST /api/v1/auth/check-number`.
>    - If `registered: true` -> call `POST /api/v1/auth/login` and log the user in.
>    - If `registered: false` -> open Registration / Create Account form (with dropdowns for `department` and `employmentType`, date pickers formatted as `YYYY-MM-DD`, and optional `emergencyContact`, `employeeId`, `profileImage`), submit to `POST /api/v1/create-account`, and store the returned tokens + account.
> 4. Implement auth storage + HTTP interceptor:
>    - Attach `Authorization: Bearer <accessToken>` on protected routes.
>    - On `401`: if the error indicates another device logged in or session was logged out, immediately clear local auth state, show the server error message, and redirect to Login. Otherwise call `POST /api/v1/auth/refresh` once (using a single-flight refresh lock), save the new `accessToken` + `refreshToken`, and retry the request; if refresh fails, clear auth state and redirect to Login.
> 5. Build/connect Accounts list (with `department`, `employmentType`, and `search` filters), Account detail/profile (`GET /api/v1/auth/me` & `GET /api/v1/accounts/:id`), Edit Account (`PATCH /api/v1/update-account/:id`), Delete Account (`DELETE /api/v1/delete-account/:id`), and Logout (`POST /api/v1/auth/logout`), showing `details` field errors on `400` and conflict messages on `409`.

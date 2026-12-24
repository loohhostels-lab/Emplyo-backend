# Accounts & Auth API (v1)

Base URL: `/api/v1`

All endpoints accept and return `application/json`.

## Authentication & Single-Device Session Enforcement

- Protected routes require header: `Authorization: Bearer <accessToken>`
- **Both `POST /api/v1/create-account` and `POST /api/v1/auth/login` return:**
  - `account`
  - `accessToken` (JWT, default `15m`)
  - `refreshToken` (JWT, default `30d`)
  - `tokenType` (`"Bearer"`)
  - `expiresIn`
- **Single-Device Session Enforcement (`user_sessions` table):** Sessions and refresh token hashes are stored in a dedicated **`user_sessions`** table (`src/db/schemas/session.schema.ts`) with `accountId`, `refreshTokenHash`, `deviceInfo`, `ipAddress`, `isActive`, `expiresAt`, `revokedAt`, and `revokedReason`. When the same `number` logs in on a second device, all previous active session rows are revoked (`isActive = false`, `revokedReason = "logged_in_on_another_device"`) — any API call or refresh from the first device immediately receives `401 Unauthorized` (`"Session expired: logged in on another device"`).
- **Phone Number Normalization:** All formats (`9876543210`, `+91-9876543210`, `+91 98765 43210`, `09876543210`, `919876543210`) automatically normalize to canonical `+919876543210`, so users can register with `+91-9876543210` and log in or check using `9876543210` (or vice versa).

---

## Account Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | Auto | Primary key (`TEXT`, auto-generated UUID) |
| `name` | `string` | Yes | Full name |
| `email` | `string` | Yes | Unique, valid email address (stored lowercased) |
| `number` | `string` | Yes | Unique phone number (normalized, e.g. `9876543210` / `+91-9876543210` → `+919876543210`) |
| `gender` | `string` | Yes | Gender |
| `dateOfBirth` | `string` | Yes | Calendar date in `YYYY-MM-DD` format |
| `address` | `string` | Yes | Street / residential address |
| `city` | `string` | Yes | City |
| `workLocation` | `string` | Yes | Assigned work location |
| `emergencyContact` | `string \| null` | No | Optional emergency contact |
| `employeeId` | `string \| null` | No | Optional unique employee identifier |
| `department` | `enum` | Yes | Allowed values below |
| `designation` | `string` | Yes | Designation / Role (`role` is also accepted as an alias) |
| `joiningDate` | `string` | Yes | Joining date in `YYYY-MM-DD` format |
| `employmentType` | `enum` | Yes | Allowed values below |
| `profileImage` | `string \| null` | No | Optional profile image URL or path |

### Allowed `department` values

- `Operations` (input `"Operation"` is also normalized to `"Operations"`)
- `Sales & Marketing`
- `Human Resources`
- `Customer Support`
- `Digital Marketing`

### Allowed `employmentType` values

- `Full-Time`
- `Part-Time`
- `Field Staff`
- `Remote`

---

## Auth Endpoints

### 1. Check Number Registered — `POST /api/v1/auth/check-number`

Checks whether a phone `number` already has an account (`registered: true | false`).

Request body:

```json
{
  "number": "+91-9876543210"
}
```

Response (`200 OK`):

```json
{
  "status": "ok",
  "data": {
    "number": "+91-9876543210",
    "registered": true
  }
}
```

### 2. Login by Phone Number — `POST /api/v1/auth/login`

- Send `{ "number": "+91-9876543210" }` to log in an existing account (automatically invalidates any previous device's active session).
- If the `number` is not registered yet **and** full registration fields are provided in the body, creates the account and returns `201 Created` with tokens. If only `number` is sent for an unregistered number, returns `404 Not Found`.

Request body (existing user):

```json
{
  "number": "+91-9876543210"
}
```

Response (`200 OK`):

```json
{
  "status": "ok",
  "message": "Login successful",
  "data": {
    "account": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Aarav Sharma",
      "email": "aarav@emplyo.com",
      "number": "+91-9876543210",
      "gender": "Male",
      "dateOfBirth": "1998-05-14",
      "address": "42 MG Road",
      "city": "Bengaluru",
      "workLocation": "Bengaluru HQ",
      "emergencyContact": "+91-9876500000",
      "employeeId": "EMP-001",
      "department": "Operations",
      "designation": "Operations Lead",
      "joiningDate": "2026-12-01",
      "employmentType": "Full-Time",
      "profileImage": "https://example.com/avatar.png",
      "createdAt": "2026-12-17T12:30:00.000Z",
      "updatedAt": "2026-12-24T09:10:00.000Z"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "tokenType": "Bearer",
    "expiresIn": "15m"
  }
}
```

### 3. Refresh Tokens — `POST /api/v1/auth/refresh`

Request body:

```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

Response (`200 OK`): Returns updated `account`, new `accessToken`, and rotated `refreshToken`.

### 4. Current User Profile — `GET /api/v1/auth/me` *(Protected)*

Requires `Authorization: Bearer <accessToken>`.

Response (`200 OK`): Returns `{ "status": "ok", "data": { ...account } }`.

### 5. Logout — `POST /api/v1/auth/logout` *(Protected)*

Requires `Authorization: Bearer <accessToken>`. Clears `activeSessionId` and `refreshTokenHash` in Neon DB.

Response (`200 OK`):

```json
{
  "status": "ok",
  "message": "Logged out successfully"
}
```

---

## Account CRUD Endpoints

### 1. Create Account — `POST /api/v1/create-account` *(Public)*

Creates a new account and immediately returns `accessToken` and `refreshToken`.

Request body:

```json
{
  "name": "Aarav Sharma",
  "email": "aarav@emplyo.com",
  "number": "+91-9876543210",
  "gender": "Male",
  "dateOfBirth": "1998-05-14",
  "address": "42 MG Road",
  "city": "Bengaluru",
  "workLocation": "Bengaluru HQ",
  "emergencyContact": "+91-9876500000",
  "employeeId": "EMP-001",
  "department": "Operations",
  "designation": "Operations Lead",
  "joiningDate": "2026-12-01",
  "employmentType": "Full-Time",
  "profileImage": "https://example.com/avatar.png"
}
```

Response (`201 Created`):

```json
{
  "status": "ok",
  "message": "Account created successfully",
  "data": {
    "account": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Aarav Sharma",
      "email": "aarav@emplyo.com",
      "number": "+91-9876543210",
      "gender": "Male",
      "dateOfBirth": "1998-05-14",
      "address": "42 MG Road",
      "city": "Bengaluru",
      "workLocation": "Bengaluru HQ",
      "emergencyContact": "+91-9876500000",
      "employeeId": "EMP-001",
      "department": "Operations",
      "designation": "Operations Lead",
      "joiningDate": "2026-12-01",
      "employmentType": "Full-Time",
      "profileImage": "https://example.com/avatar.png",
      "createdAt": "2026-12-17T12:30:00.000Z",
      "updatedAt": "2026-12-17T12:30:00.000Z"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "tokenType": "Bearer",
    "expiresIn": "15m"
  }
}
```

### 2. List Accounts — `GET /api/v1/accounts` *(Protected)*

Requires `Authorization: Bearer <accessToken>`.

Optional query parameters:
- `department` — Filter by department
- `employmentType` — Filter by employment type
- `search` — Case-insensitive match against `name`, `email`, `number`, `employeeId`, or `designation`

Example: `GET /api/v1/accounts?department=Operations&employmentType=Full-Time`

### 3. Get Account by ID — `GET /api/v1/accounts/:id` *(Protected)*

Requires `Authorization: Bearer <accessToken>`.

### 4. Update Account — `PUT /api/v1/update-account/:id` or `PATCH /api/v1/update-account/:id` *(Protected)*

Requires `Authorization: Bearer <accessToken>`.

### 5. Delete Account — `DELETE /api/v1/delete-account/:id` *(Protected)*

Requires `Authorization: Bearer <accessToken>`.

## Error Responses

| Status | Cause |
| --- | --- |
| `400 Bad Request` | Missing/invalid fields, invalid enum value, invalid date, or invalid `:id` |
| `401 Unauthorized` | Missing/invalid Bearer token, `SESSION_LOGGED_OUT`, or `SESSION_REVOKED` (`"error": "SESSION_REVOKED"` when logged in on another device) |
| `404 Not Found` | Account ID, phone number (on login without details), or route does not exist |
| `409 Conflict` | Duplicate `email`, `number`, or `employeeId` |
| `500 Internal Server Error` | Unexpected server or database error |

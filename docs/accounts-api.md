# Accounts CRUD API (v1)

Base URL: `/api/v1`

All endpoints accept and return `application/json`.

## Account Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | Auto | Primary key (`TEXT`, auto-generated UUID) |
| `name` | `string` | Yes | Full name |
| `email` | `string` | Yes | Unique, valid email address (stored lowercased) |
| `number` | `string` | Yes | Contact phone number |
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

## Endpoints

### 1. Create Account — `POST /api/v1/create-account`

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
  }
}
```

### 2. List Accounts — `GET /api/v1/accounts`

Optional query parameters:
- `department` — Filter by department
- `employmentType` — Filter by employment type
- `search` — Case-insensitive match against `name`, `email`, `employeeId`, or `designation`

Example: `GET /api/v1/accounts?department=Operations&employmentType=Full-Time`

Response (`200 OK`):

```json
{
  "status": "ok",
  "count": 1,
  "data": [ ... ]
}
```

### 3. Get Account by ID — `GET /api/v1/accounts/:id`

Response (`200 OK`):

```json
{
  "status": "ok",
  "data": { ... }
}
```

### 4. Update Account — `PUT /api/v1/update-account/:id` or `PATCH /api/v1/update-account/:id`

Send any subset of account fields to update:

```json
{
  "department": "Digital Marketing",
  "designation": "Growth Lead",
  "employmentType": "Remote"
}
```

Response (`200 OK`):

```json
{
  "status": "ok",
  "message": "Account updated successfully",
  "data": { ... }
}
```

### 5. Delete Account — `DELETE /api/v1/delete-account/:id`

Response (`200 OK`):

```json
{
  "status": "ok",
  "message": "Account deleted successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

## Error Responses

| Status | Cause |
| --- | --- |
| `400 Bad Request` | Missing/invalid fields, invalid enum value, invalid date, or invalid `:id` |
| `404 Not Found` | Account ID or route does not exist |
| `409 Conflict` | Duplicate `email` or `employeeId` |
| `500 Internal Server Error` | Unexpected server or database error |

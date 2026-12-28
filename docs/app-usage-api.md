# On Duty App Usage API (v1)

Base URL: `/api/v1`  
All endpoints require `Authorization: Bearer <accessToken>` (single-device session enforced).

## Database Tables (`src/db/schemas/appUsage.schema.ts`)

Normalized into 3 PostgreSQL tables:
1. `daily_app_usage` — `UNIQUE(user_id, duty_date)`, stores `dutyRanges` JSONB and server-computed totals (`totalDutySeconds`, `totalForegroundMillis`, `totalOtherForegroundMillis`, `totalAppsCount`, `totalOpenCount`).
2. `daily_app_usage_items` — `UNIQUE(daily_app_usage_id, package_name)`, stores per-app breakdown (`foregroundMillis`, `openCount`, `lastUsedAt`, `isWorkApp`).
3. `daily_app_usage_hourly` — `UNIQUE(app_usage_item_id, hour_start)`, stores per-hour foreground usage buckets.

> **No Icons Stored:** `iconBytes` is rejected (`400 Bad Request`); keep app icons on-device only.

---

## Endpoints

### 1. Sync On Duty App Usage — `POST /api/v1/duty/app-usage/sync`

Idempotent upsert for `(userId, dutyDate)`. Duplicate `packageName` entries in `apps` are merged automatically.

- **Work app allowlist:** `com.example.emplyo` (overridable via `WORK_APP_PACKAGES` comma-separated env var).
- **Validation caps:**
  - `apps`: max `100` items per day
  - `hourly`: max `48` entries per app
  - `foregroundMillis`: `1000`–`86400000`
  - `openCount`: `1`–`10000`
  - `dutyRanges`: `endTime > startTime`, no timestamps > `+5 min` in the future
  - Max request body size: `512kb`

Response (`200 OK`):

```json
{
  "success": true,
  "status": "ok",
  "message": "On duty app usage synced successfully.",
  "data": {
    "id": "...",
    "dutyDate": "2026-12-28",
    "timezone": "Asia/Kolkata",
    "totalDutySeconds": 23400,
    "totalForegroundMillis": 5220000,
    "totalOtherForegroundMillis": 1980000,
    "totalAppsCount": 2,
    "totalOpenCount": 22,
    "syncedAt": "2026-12-28T10:30:05.120Z"
  }
}
```

### 2. Get Single-Day App Usage — `GET /api/v1/duty/app-usage`

Query parameters:
- `date=YYYY-MM-DD` (defaults to today in `Asia/Kolkata`)
- `includeSelf=true|false` (default `true`; when `false`, excludes work apps and recomputes returned totals & `sharePercent`)

Returns `200 OK` with consistent structure (`apps: []` when no record exists for that date).

### 3. Get App Usage History — `GET /api/v1/duty/app-usage/history`

Query parameters:
- `from=YYYY-MM-DD` (default 30 days ago)
- `to=YYYY-MM-DD` (default today)
- `limit` (`1`–`100`, default `30`)

### 4. Admin / Manager Report — `GET /api/v1/admin/duty/app-usage`

Requires `role` = `ADMIN` or `MANAGER` (`403 Forbidden` for `EMPLOYEE`).

Query parameters:
- `userId` (optional)
- `date=YYYY-MM-DD` (optional)
- `from=YYYY-MM-DD`, `to=YYYY-MM-DD` (optional)
- `page` (default `1`), `limit` (`1`–`100`, default `20`)

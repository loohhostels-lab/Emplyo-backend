# Module 2: Duty Management API (v1)

Base URL: `/api/v1/duty`  
All endpoints require `Authorization: Bearer <accessToken>` (single-device session enforced).

## UI Mapping (Duty Dashboard)

The `GET /api/v1/duty/status` response directly powers every widget on the Duty UI:

- **Duty Status Badge:** `dutyStatus` (`"ON_DUTY"`, `"ON_BREAK"`, `"OFF_DUTY"`)
- **Started at:** `activeShift.startTime` (or `todaySummary.firstStartTime`) formatted in local time (e.g. `2:37 PM`)
- **Live Timer (`00:10:44` Total Working Today):** `todaySummary.timerFormatted` + `todaySummary.totalWorkingSeconds` + `serverTime` (increment locally every 1 second when `dutyStatus == "ON_DUTY"`; pause when `"ON_BREAK"` or `"OFF_DUTY"`)
- **Primary Button (`Duty ON` / `Duty OFF`):** Calls `POST /api/v1/duty/on` when `isOnDuty == false`, or `POST /api/v1/duty/off` when `isOnDuty == true`
- **Working Time Card (`00h 10m`):** `todaySummary.workingFormatted`
- **Break Time Card (`00h 00m`):** `todaySummary.breakFormatted`
- **Attendance Card (`Present` / `Dec 28, 2026`):** `attendanceStatus` + `dutyDate`

---

## Endpoints

### 1. Get Live Duty Status — `GET /api/v1/duty/status`

Optional query: `?date=YYYY-MM-DD` (defaults to today in `Asia/Kolkata`).

Response (`200 OK`):

```json
{
  "status": "ok",
  "data": {
    "dutyStatus": "ON_DUTY",
    "isOnDuty": true,
    "isOnBreak": false,
    "attendanceStatus": "Present",
    "dutyDate": "2026-12-28",
    "serverTime": "2026-12-28T09:18:00.000Z",
    "activeShift": {
      "id": "...",
      "dutyDate": "2026-12-28",
      "status": "ON_DUTY",
      "startTime": "2026-12-28T09:07:16.000Z",
      "endTime": null,
      "liveWorkingSeconds": 644,
      "liveBreakSeconds": 0,
      "workingFormatted": "00h 10m",
      "breakFormatted": "00h 00m",
      "activeBreak": null,
      "breaks": []
    },
    "todaySummary": {
      "dutyDate": "2026-12-28",
      "attendanceStatus": "Present",
      "totalWorkingSeconds": 644,
      "totalBreakSeconds": 0,
      "workingFormatted": "00h 10m",
      "breakFormatted": "00h 00m",
      "timerFormatted": "00:10:44",
      "shiftsCount": 1,
      "firstStartTime": "2026-12-28T09:07:16.000Z",
      "lastEndTime": null
    },
    "todayShifts": [ ... ]
  }
}
```

### 2. Duty ON — `POST /api/v1/duty/on`

Optional request body:

```json
{
  "note": "Started morning shift"
}
```

- Returns `201 Created` with `{ shift, dashboard }`.
- Returns `409 Conflict` if an active shift is already running.

### 3. Duty OFF — `POST /api/v1/duty/off`

Optional request body:

```json
{
  "note": "Completed shift"
}
```

- Automatically closes any open break, computes `totalWorkingSeconds = (endTime - startTime) - totalBreakSeconds`, and marks the shift `COMPLETED`.
- Returns `200 OK` with `{ shift, dashboard }`.

### 4. Start Break — `POST /api/v1/duty/break/start`

Optional request body:

```json
{
  "breakType": "MANUAL",
  "reason": "Lunch break"
}
```

(`breakType` allowed: `"MANUAL"`, `"AUTO"` — defaults to `"MANUAL"`.)

- Returns `201 Created` with `{ breakRecord, shift, dashboard }`.

### 5. End Break — `POST /api/v1/duty/break/end`

- Closes the currently open break, updates `totalBreakSeconds`, and resumes `"ON_DUTY"`.
- Returns `200 OK` with `{ breakRecord, shift, dashboard }`.

### 6. Log Completed Break Interval — `POST /api/v1/duty/break/log`

For automated idle tracking or manual post-entry of a break window:

```json
{
  "breakType": "AUTO",
  "reason": "Idle pause detected",
  "startTime": "2026-12-28T09:15:00.000Z",
  "endTime": "2026-12-28T09:20:00.000Z"
}
```

*(Optional `shiftId` targets a specific past shift; defaults to the active shift. Overlaps return `409 Conflict`.)*

### 7. Daily Duty History — `GET /api/v1/duty/history`

Optional query parameters:
- `date=YYYY-MM-DD`
- `from=YYYY-MM-DD`
- `to=YYYY-MM-DD`
- `limit` (`1`–`100`, default `30`)

Response (`200 OK`): Returns `{ count, dailySummaries, shifts }`, with shifts and break logs grouped per date.

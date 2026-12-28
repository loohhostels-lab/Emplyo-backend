# emplyo-backend

Backend service for Emplyo built with [Bun](https://bun.com), Express 5, [Drizzle ORM](https://orm.drizzle.team), and [Neon](https://neon.tech) Serverless PostgreSQL.

## Setup

Install dependencies:

```bash
bun install
```

Copy `.env.example` to `.env` and fill in your Neon connection string:

```bash
cp .env.example .env
```

Push the Drizzle schema to Neon DB:

```bash
bun run db:push
```

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port on which the HTTP server listens |
| `DATABASE_URL` | *(required)* | Neon PostgreSQL connection string (`postgresql://...`) |
| `JWT_ACCESS_SECRET` | *(runtime fallback in dev)* | Secret used to sign/verify Bearer access tokens |
| `JWT_REFRESH_SECRET` | *(runtime fallback in dev)* | Secret used to sign/verify refresh tokens |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | `30d` | Refresh token lifetime |

## Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start the server in watch mode (`bun --watch index.ts`) |
| `bun run start` | Start the server (`bun run index.ts`) |
| `bun run typecheck` | Run TypeScript type checking (`bun check`) |
| `bun fmt` | Format code with Bun |
| `bun run db:generate` | Generate Drizzle SQL migrations into `./drizzle` |
| `bun run db:push` | Push Drizzle schema directly to Neon PostgreSQL |
| `bun run db:migrate` | Apply generated Drizzle migrations |
| `bun run db:studio` | Open Drizzle Studio to inspect database tables |

## Database (`src/config/db.ts` & `src/db/schemas/`)

Uses `@neondatabase/serverless` (`neon(process.env.DATABASE_URL)`) with Drizzle ORM (`drizzle-orm/neon-http`):

- `db` — Drizzle ORM database client bound to `src/db/schemas/index.ts`.
- `sql` — Underlying Neon tagged-template SQL client.
- `checkDatabaseConnection()` — Executes `SELECT 1` to verify database connectivity.
- `accounts` (`src/db/schemas/account.schema.ts`) — Drizzle `pgTable` definition for the `accounts` table (`id` is `TEXT` UUID primary key, `number` is normalized & unique).
- `userSessions` (`src/db/schemas/session.schema.ts`) — Separate Drizzle `pgTable` (`user_sessions`) storing `refreshTokenHash`, `deviceInfo`, `ipAddress`, `isActive`, `expiresAt`, `revokedAt`, and `revokedReason` for single-device session enforcement.
- `dutyShifts` & `dutyBreaks` (`src/db/schemas/duty.schema.ts`) — Drizzle `pgTable` schemas for Duty ON/OFF shifts, working/break seconds, and manual/automated break logs.
- `dailyAppUsage`, `dailyAppUsageItems`, & `dailyAppUsageHourly` (`src/db/schemas/appUsage.schema.ts`) — Normalized PostgreSQL tables for On Duty App Usage sync, per-app breakdown, and hourly buckets.

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Root status check |
| `GET` | `/health` | Server & Neon PostgreSQL health check |
| `GET` | `/docs` | Interactive Scalar API Reference UI |
| `GET` | `/openapi.json` | OpenAPI 3.1 JSON specification |
| `POST` | `/api/v1/auth/check-number` | Check if a phone `number` is already registered |
| `POST` | `/api/v1/auth/login` | Login by `number` (or auto-create with full details); invalidates prior device |
| `POST` | `/api/v1/auth/refresh` | Rotate access & refresh tokens |
| `GET` | `/api/v1/auth/me` | Get authenticated user profile *(Bearer)* |
| `POST` | `/api/v1/auth/logout` | Logout current session *(Bearer)* |
| `POST` | `/api/v1/create-account` | Create a new account & return tokens |
| `GET` | `/api/v1/accounts` | List all accounts *(Bearer)* |
| `GET` | `/api/v1/accounts/:id` | Get a single account by ID *(Bearer)* |
| `PUT` / `PATCH` | `/api/v1/update-account/:id` | Update an account *(Bearer)* |
| `DELETE` | `/api/v1/delete-account/:id` | Delete an account *(Bearer)* |
| `GET` | `/api/v1/duty/status` | Live duty status & today's working/break summary *(Bearer)* |
| `POST` | `/api/v1/duty/on` | Turn Duty ON & record start timestamp *(Bearer)* |
| `POST` | `/api/v1/duty/off` | Turn Duty OFF & calculate net working hours *(Bearer)* |
| `POST` | `/api/v1/duty/break/start` | Start manual or automated break *(Bearer)* |
| `POST` | `/api/v1/duty/break/end` | End active break & resume duty *(Bearer)* |
| `POST` | `/api/v1/duty/break/log` | Log a completed break interval *(Bearer)* |
| `GET` | `/api/v1/duty/history` | Daily duty history & cumulative durations *(Bearer)* |
| `POST` | `/api/v1/duty/app-usage/sync` | Idempotent upsert of daily on-duty app usage *(Bearer)* |
| `GET` | `/api/v1/duty/app-usage` | Get single-day on-duty app usage *(Bearer)* |
| `GET` | `/api/v1/duty/app-usage/history` | Get multi-day on-duty app usage summaries *(Bearer)* |
| `GET` | `/api/v1/admin/duty/app-usage` | Paginated Admin/Manager app usage report *(Bearer, Admin/Manager)* |

Full request/response schemas and validation rules are documented in:
- [docs/accounts-api.md](./docs/accounts-api.md) *(Accounts & Auth)*
- [docs/duty-api.md](./docs/duty-api.md) *(Module 2: Duty Management)*
- [docs/app-usage-api.md](./docs/app-usage-api.md) *(On Duty App Usage)*
- [docs/frontend-integration-guide.md](./docs/frontend-integration-guide.md) *(Flutter MVC + Dio + MultiProvider AI handoff)*

## Deployment (Render)

Ready to deploy via Docker + `render.yaml` Blueprint. See [docs/deployment-render.md](./docs/deployment-render.md) for step-by-step instructions to take both the API and Scalar `/docs` live on Render.

## Project Structure

```text
.
├── .dockerignore                       # Files excluded from Docker build context
├── .env.example                        # Example environment variables template
├── Dockerfile                          # Production Bun container image for Render
├── drizzle.config.ts                   # Drizzle Kit configuration
├── index.ts                            # Express app setup, middleware, routes, and startup
├── package.json                        # Project metadata, scripts, and dependencies
├── render.yaml                         # Render Blueprint deployment configuration
├── tsconfig.json                       # TypeScript configuration
├── docs/
│   ├── accounts-api.md                 # Accounts & Auth API documentation
│   ├── app-usage-api.md                # On Duty App Usage API documentation
│   ├── deployment-render.md            # Render deployment guide
│   ├── duty-api.md                     # Duty Management API documentation
│   └── frontend-integration-guide.md   # Complete frontend / AI handoff specification
└── src/
    ├── config/
    │   └── db.ts                       # Neon + Drizzle ORM client (db, sql) and health check
    ├── controllers/
    │   ├── account.controller.ts       # HTTP request/response handlers for accounts
    │   ├── appUsage.controller.ts      # On-duty app usage & admin report handlers
    │   ├── auth.controller.ts          # Auth handlers (login, refresh, me, logout)
    │   └── duty.controller.ts          # Duty ON/OFF, break, status, and history handlers
    ├── db/
    │   └── schemas/
    │       ├── account.schema.ts       # Drizzle PostgreSQL schema for `accounts` table
    │       ├── appUsage.schema.ts      # Drizzle schemas for `daily_app_usage*` tables
    │       ├── duty.schema.ts          # Drizzle PostgreSQL schemas for `duty_shifts` & `duty_breaks`
    │       ├── session.schema.ts       # Drizzle PostgreSQL schema for `user_sessions` table
    │       └── index.ts                # Barrel export of all database schemas
    ├── docs/
    │   └── openapi.ts                  # OpenAPI 3.1 spec served at /openapi.json for Scalar UI
    ├── middleware/
    │   ├── auth.middleware.ts          # Bearer JWT verification + session & role guards
    │   └── errorHandler.ts             # 404 & global JSON error-handling middleware
    ├── models/
    │   ├── account.model.ts            # Re-exported schema types & request/filter interfaces
    │   ├── appUsage.model.ts           # On-duty app usage sync, detail, and history types
    │   └── duty.model.ts               # Duty status, shift view, and daily history interfaces
    ├── routes/
    │   └── v1/
    │       ├── account.routes.ts       # v1 account CRUD route definitions
    │       ├── admin.routes.ts         # v1 admin reporting route definitions
    │       ├── auth.routes.ts          # v1 auth route definitions
    │       ├── duty.routes.ts          # v1 duty & app usage route definitions
    │       └── index.ts                # v1 API router mounted at /api/v1
    ├── services/
    │   ├── account.service.ts          # Drizzle ORM CRUD queries for accounts
    │   ├── appUsage.service.ts         # On-duty app usage upsert & reporting queries
    │   ├── auth.service.ts             # Number login, token rotation, and session logout
    │   └── duty.service.ts             # Duty ON/OFF, break tracking, and history queries
    └── utils/
        ├── accountValidation.ts        # Payload, date, enum, and filter validation
        ├── appError.ts                 # Typed HTTP error class
        ├── appUsageValidation.ts       # App usage deduplication & sanity cap validation
        ├── dutyValidation.ts           # Duty timestamps, break types, and duration formatters
        ├── jwt.ts                      # HS256 JWT signing/verification & SHA-256 token hashing
        └── phone.ts                    # Phone number normalization across formats
```

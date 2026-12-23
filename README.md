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
- `accounts` (`src/db/schemas/account.schema.ts`) — Drizzle `pgTable` definition for the `accounts` table (`id` is `TEXT` UUID primary key).

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Root status check |
| `GET` | `/health` | Server & Neon PostgreSQL health check |
| `GET` | `/docs` | Interactive Scalar API Reference UI |
| `GET` | `/openapi.json` | OpenAPI 3.1 JSON specification |
| `POST` | `/api/v1/create-account` | Create a new account |
| `GET` | `/api/v1/accounts` | List all accounts (with optional filters) |
| `GET` | `/api/v1/accounts/:id` | Get a single account by ID |
| `PUT` / `PATCH` | `/api/v1/update-account/:id` | Update an account |
| `DELETE` | `/api/v1/delete-account/:id` | Delete an account |

Full request/response schemas and validation rules are documented in [docs/accounts-api.md](./docs/accounts-api.md).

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
│   ├── accounts-api.md                 # Accounts CRUD API documentation
│   └── deployment-render.md            # Render deployment guide
└── src/
    ├── config/
    │   └── db.ts                       # Neon + Drizzle ORM client (db, sql) and health check
    ├── controllers/
    │   └── account.controller.ts       # HTTP request/response handlers for accounts
    ├── db/
    │   └── schemas/
    │       ├── account.schema.ts       # Drizzle PostgreSQL schema for `accounts` table
    │       └── index.ts                # Barrel export of all database schemas
    ├── docs/
    │   └── openapi.ts                  # OpenAPI 3.1 spec served at /openapi.json for Scalar UI
    ├── middleware/
    │   └── errorHandler.ts             # 404 & global JSON error-handling middleware
    ├── models/
    │   └── account.model.ts            # Re-exported schema types & request/filter interfaces
    ├── routes/
    │   └── v1/
    │       ├── account.routes.ts       # v1 account CRUD route definitions
    │       └── index.ts                # v1 API router mounted at /api/v1
    ├── services/
    │   └── account.service.ts          # Drizzle ORM CRUD queries for accounts
    └── utils/
        ├── accountValidation.ts        # Payload, date, enum, and filter validation
        └── appError.ts                 # Typed HTTP error class
```

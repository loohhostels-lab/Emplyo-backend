import {
  DEPARTMENTS,
  EMPLOYMENT_TYPES,
} from "../db/schemas/account.schema.ts";
import {
  BREAK_TYPES,
  DUTY_SHIFT_STATUSES,
} from "../db/schemas/duty.schema.ts";

const accountProperties = {
  id: {
    type: "string",
    format: "uuid",
    example: "550e8400-e29b-41d4-a716-446655440000",
    description: "Auto-generated UUID primary key (TEXT)",
  },
  name: { type: "string", example: "Aarav Sharma" },
  email: { type: "string", format: "email", example: "aarav@emplyo.com" },
  number: { type: "string", example: "+91-9876543210" },
  gender: { type: "string", example: "Male" },
  dateOfBirth: { type: "string", format: "date", example: "1998-05-14" },
  address: { type: "string", example: "42 MG Road" },
  city: { type: "string", example: "Bengaluru" },
  workLocation: { type: "string", example: "Bengaluru HQ" },
  emergencyContact: {
    type: ["string", "null"],
    example: "+91-9876500000",
  },
  employeeId: {
    type: ["string", "null"],
    example: "EMP-001",
  },
  department: {
    type: "string",
    enum: [...DEPARTMENTS],
    example: "Operations",
  },
  designation: {
    type: "string",
    example: "Operations Lead",
    description:
      "Designation / Role (`role` is also accepted as an alias on write requests)",
  },
  joiningDate: { type: "string", format: "date", example: "2026-12-01" },
  employmentType: {
    type: "string",
    enum: [...EMPLOYMENT_TYPES],
    example: "Full-Time",
  },
  profileImage: {
    type: ["string", "null"],
    example: "https://example.com/avatar.png",
  },
  createdAt: {
    type: "string",
    format: "date-time",
    example: "2026-12-23T10:30:00.000Z",
  },
  updatedAt: {
    type: "string",
    format: "date-time",
    example: "2026-12-23T10:30:00.000Z",
  },
} as const;

const createAccountInputProperties = {
  name: accountProperties.name,
  email: accountProperties.email,
  number: accountProperties.number,
  gender: accountProperties.gender,
  dateOfBirth: accountProperties.dateOfBirth,
  address: accountProperties.address,
  city: accountProperties.city,
  workLocation: accountProperties.workLocation,
  emergencyContact: accountProperties.emergencyContact,
  employeeId: accountProperties.employeeId,
  department: accountProperties.department,
  designation: accountProperties.designation,
  joiningDate: accountProperties.joiningDate,
  employmentType: accountProperties.employmentType,
  profileImage: accountProperties.profileImage,
} as const;

const authResponseSchema = {
  type: "object",
  properties: {
    account: { $ref: "#/components/schemas/Account" },
    accessToken: {
      type: "string",
      example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    },
    refreshToken: {
      type: "string",
      example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    },
    tokenType: { type: "string", example: "Bearer" },
    expiresIn: { type: "string", example: "15m" },
  },
} as const;

const unauthorizedResponse = {
  description:
    "Missing/invalid Bearer token or session expired because user logged in on another device",
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/ErrorResponse" },
    },
  },
} as const;

/**
 * OpenAPI 3.1 specification rendered by Scalar at `/docs` and served at `/openapi.json`.
 */
export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "Emplyo Backend API",
    version: "1.0.0",
    description:
      "REST API for Emplyo built with Bun, Express 5, Drizzle ORM, Neon PostgreSQL, dedicated `user_sessions` tracking, and Bearer JWT Single-Device Session Auth.",
  },
  servers: [
    {
      url: "/",
      description: "Current server",
    },
  ],
  tags: [
    { name: "System", description: "Server and database health checks" },
    {
      name: "Auth",
      description:
        "Phone-number login, Bearer access/refresh tokens, and single-device session enforcement",
    },
    { name: "Accounts", description: "Employee account CRUD operations" },
    {
      name: "Duty Management",
      description:
        "Real-time Duty ON/OFF, working/break timer breakdown, break logging, and daily duty history",
    },
  ],
  paths: {
    "/": {
      get: {
        tags: ["System"],
        summary: "Root status check",
        responses: {
          "200": {
            description: "Server is running",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Emplyo Backend is running",
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/health": {
      get: {
        tags: ["System"],
        summary: "Health & Neon DB check",
        responses: {
          "200": {
            description: "Server and Neon PostgreSQL are connected",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    database: { type: "string", example: "connected" },
                    uptime: { type: "number", example: 12.345 },
                    timestamp: {
                      type: "string",
                      format: "date-time",
                      example: "2026-12-23T10:30:00.000Z",
                    },
                  },
                },
              },
            },
          },
          "503": {
            description: "Database unreachable",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "error" },
                    database: { type: "string", example: "disconnected" },
                    uptime: { type: "number" },
                    timestamp: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/v1/auth/check-number": {
      post: {
        tags: ["Auth"],
        summary: "Check if phone number is already registered",
        description:
          "Accepts any common format (`9876543210`, `+91-9876543210`, `09876543210`, `919876543210`), normalizes to `+919876543210`, and returns `{ number, registered: true | false }`.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["number"],
                properties: {
                  number: { type: "string", example: "9876543210" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Registration status checked",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    data: {
                      type: "object",
                      properties: {
                        number: { type: "string", example: "+91-9876543210" },
                        registered: { type: "boolean", example: true },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": {
            description: "Validation failed",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Login by phone number (or register with full details)",
        description:
          "Send `{ number }` in any format (`9876543210`, `+91-9876543210`, `09876543210`, `919876543210`) to log in. Logging in on a new device revokes previous active rows in `user_sessions` automatically. If the number does not exist yet and full account registration fields are included, creates the account and returns tokens.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["number"],
                properties: {
                  number: { type: "string", example: "9876543210" },
                  deviceInfo: {
                    type: "string",
                    example: "Android Pixel 8",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Login successful (previous device session invalidated)",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: { type: "string", example: "Login successful" },
                    data: authResponseSchema,
                  },
                },
              },
            },
          },
          "201": {
            description:
              "Account created and logged in (when full details were provided for a new number)",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Account created and logged in successfully",
                    },
                    data: authResponseSchema,
                  },
                },
              },
            },
          },
          "400": {
            description: "Validation failed",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "404": {
            description:
              "Account not found for this number (when only number is sent)",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/auth/refresh": {
      post: {
        tags: ["Auth"],
        summary: "Refresh access & refresh tokens",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["refreshToken"],
                properties: {
                  refreshToken: {
                    type: "string",
                    example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Tokens refreshed successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Tokens refreshed successfully",
                    },
                    data: authResponseSchema,
                  },
                },
              },
            },
          },
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/v1/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Get current authenticated account",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": {
            description: "Authenticated account profile",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    data: { $ref: "#/components/schemas/Account" },
                  },
                },
              },
            },
          },
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/v1/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Logout current session",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": {
            description: "Logged out successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Logged out successfully",
                    },
                  },
                },
              },
            },
          },
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/v1/create-account": {
      post: {
        tags: ["Accounts"],
        summary: "Create account & issue access/refresh tokens",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateAccountRequest" },
            },
          },
        },
        responses: {
          "201": {
            description: "Account created successfully with Bearer token pair",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Account created successfully",
                    },
                    data: authResponseSchema,
                  },
                },
              },
            },
          },
          "400": {
            description: "Validation failed",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "409": {
            description: "Duplicate email, number, or employeeId",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/accounts": {
      get: {
        tags: ["Accounts"],
        summary: "List accounts",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: "department",
            in: "query",
            required: false,
            schema: { type: "string", enum: [...DEPARTMENTS] },
          },
          {
            name: "employmentType",
            in: "query",
            required: false,
            schema: { type: "string", enum: [...EMPLOYMENT_TYPES] },
          },
          {
            name: "search",
            in: "query",
            required: false,
            description:
              "Case-insensitive match against name, email, number, employeeId, or designation",
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "List of accounts",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    count: { type: "integer", example: 1 },
                    data: {
                      type: "array",
                      items: { $ref: "#/components/schemas/Account" },
                    },
                  },
                },
              },
            },
          },
          "400": {
            description: "Invalid query filter",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/v1/accounts/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string" },
          example: "550e8400-e29b-41d4-a716-446655440000",
        },
      ],
      get: {
        tags: ["Accounts"],
        summary: "Get account by ID",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": {
            description: "Account found",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    data: { $ref: "#/components/schemas/Account" },
                  },
                },
              },
            },
          },
          "401": unauthorizedResponse,
          "404": {
            description: "Account not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/update-account/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string" },
          example: "550e8400-e29b-41d4-a716-446655440000",
        },
      ],
      put: {
        tags: ["Accounts"],
        summary: "Update account (PUT)",
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateAccountRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Account updated successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Account updated successfully",
                    },
                    data: { $ref: "#/components/schemas/Account" },
                  },
                },
              },
            },
          },
          "400": {
            description: "Validation failed",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "401": unauthorizedResponse,
          "404": {
            description: "Account not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "409": {
            description: "Duplicate email, number, or employeeId",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
      patch: {
        tags: ["Accounts"],
        summary: "Update account (PATCH)",
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateAccountRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Account updated successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Account updated successfully",
                    },
                    data: { $ref: "#/components/schemas/Account" },
                  },
                },
              },
            },
          },
          "400": {
            description: "Validation failed",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "401": unauthorizedResponse,
          "404": {
            description: "Account not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "409": {
            description: "Duplicate email, number, or employeeId",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/delete-account/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string" },
          example: "550e8400-e29b-41d4-a716-446655440000",
        },
      ],
      delete: {
        tags: ["Accounts"],
        summary: "Delete account",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": {
            description: "Account deleted successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Account deleted successfully",
                    },
                    data: {
                      type: "object",
                      properties: {
                        id: {
                          type: "string",
                          example: "550e8400-e29b-41d4-a716-446655440000",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": unauthorizedResponse,
          "404": {
            description: "Account not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/duty/status": {
      get: {
        tags: ["Duty Management"],
        summary: "Get live duty status & today's working/break summary",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: "date",
            in: "query",
            required: false,
            description: "Date in YYYY-MM-DD (defaults to today in Asia/Kolkata)",
            schema: { type: "string", format: "date", example: "2026-12-28" },
          },
        ],
        responses: {
          "200": {
            description: "Duty status dashboard",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    data: { $ref: "#/components/schemas/DutyStatusDashboard" },
                  },
                },
              },
            },
          },
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/v1/duty/on": {
      post: {
        tags: ["Duty Management"],
        summary: "Duty ON (start active shift)",
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  note: { type: "string", example: "Started shift from office" },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Duty turned ON",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Duty turned ON successfully",
                    },
                    data: {
                      type: "object",
                      properties: {
                        shift: { $ref: "#/components/schemas/DutyShift" },
                        dashboard: {
                          $ref: "#/components/schemas/DutyStatusDashboard",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": unauthorizedResponse,
          "409": {
            description: "Duty is already ON",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/duty/off": {
      post: {
        tags: ["Duty Management"],
        summary: "Duty OFF (end active shift & calculate net working hours)",
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  note: { type: "string", example: "Shift completed" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Duty turned OFF",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Duty turned OFF successfully",
                    },
                    data: {
                      type: "object",
                      properties: {
                        shift: { $ref: "#/components/schemas/DutyShift" },
                        dashboard: {
                          $ref: "#/components/schemas/DutyStatusDashboard",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": {
            description: "No active duty shift",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/v1/duty/break/start": {
      post: {
        tags: ["Duty Management"],
        summary: "Start break (manual or automated)",
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  breakType: {
                    type: "string",
                    enum: [...BREAK_TYPES],
                    example: "MANUAL",
                  },
                  reason: { type: "string", example: "Lunch break" },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Break started",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Break started successfully",
                    },
                    data: {
                      type: "object",
                      properties: {
                        breakRecord: { $ref: "#/components/schemas/DutyBreak" },
                        shift: { $ref: "#/components/schemas/DutyShift" },
                        dashboard: {
                          $ref: "#/components/schemas/DutyStatusDashboard",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": {
            description: "Duty must be ON before starting a break",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "401": unauthorizedResponse,
          "409": {
            description: "Break already active",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/duty/break/end": {
      post: {
        tags: ["Duty Management"],
        summary: "End active break & resume duty",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": {
            description: "Break ended",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Break ended successfully",
                    },
                    data: {
                      type: "object",
                      properties: {
                        breakRecord: { $ref: "#/components/schemas/DutyBreak" },
                        shift: { $ref: "#/components/schemas/DutyShift" },
                        dashboard: {
                          $ref: "#/components/schemas/DutyStatusDashboard",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": {
            description: "No active break found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/v1/duty/break/log": {
      post: {
        tags: ["Duty Management"],
        summary: "Log a completed break interval (manual or automated)",
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["startTime", "endTime"],
                properties: {
                  shiftId: { type: "string" },
                  breakType: {
                    type: "string",
                    enum: [...BREAK_TYPES],
                    example: "AUTO",
                  },
                  reason: { type: "string", example: "Idle pause detected" },
                  startTime: {
                    type: "string",
                    format: "date-time",
                    example: "2026-12-28T09:15:00.000Z",
                  },
                  endTime: {
                    type: "string",
                    format: "date-time",
                    example: "2026-12-28T09:25:00.000Z",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Break logged and totals recalculated",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    message: {
                      type: "string",
                      example: "Break logged successfully",
                    },
                    data: {
                      type: "object",
                      properties: {
                        breakRecord: { $ref: "#/components/schemas/DutyBreak" },
                        shift: { $ref: "#/components/schemas/DutyShift" },
                        dashboard: {
                          $ref: "#/components/schemas/DutyStatusDashboard",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": {
            description: "Invalid break timestamps",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "401": unauthorizedResponse,
          "409": {
            description: "Overlapping break interval",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/duty/history": {
      get: {
        tags: ["Duty Management"],
        summary: "Get daily duty history & cumulative durations",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: "date",
            in: "query",
            required: false,
            schema: { type: "string", format: "date" },
          },
          {
            name: "from",
            in: "query",
            required: false,
            schema: { type: "string", format: "date" },
          },
          {
            name: "to",
            in: "query",
            required: false,
            schema: { type: "string", format: "date" },
          },
          {
            name: "limit",
            in: "query",
            required: false,
            schema: { type: "integer", minimum: 1, maximum: 100, default: 30 },
          },
        ],
        responses: {
          "200": {
            description: "Daily duty history",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    data: {
                      type: "object",
                      properties: {
                        count: { type: "integer", example: 2 },
                        dailySummaries: {
                          type: "array",
                          items: { $ref: "#/components/schemas/DutyHistoryDay" },
                        },
                        shifts: {
                          type: "array",
                          items: { $ref: "#/components/schemas/DutyShift" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": unauthorizedResponse,
        },
      },
    },
  },
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description:
          "Pass `Authorization: Bearer <accessToken>` obtained from `/api/v1/create-account`, `/api/v1/auth/login`, or `/api/v1/auth/refresh`.",
      },
    },
    schemas: {
      Account: {
        type: "object",
        properties: accountProperties,
      },
      CreateAccountRequest: {
        type: "object",
        required: [
          "name",
          "email",
          "number",
          "gender",
          "dateOfBirth",
          "address",
          "city",
          "workLocation",
          "department",
          "designation",
          "joiningDate",
          "employmentType",
        ],
        properties: createAccountInputProperties,
      },
      UpdateAccountRequest: {
        type: "object",
        properties: createAccountInputProperties,
      },
      DutyBreak: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          shiftId: { type: "string", format: "uuid" },
          accountId: { type: "string", format: "uuid" },
          breakType: { type: "string", enum: [...BREAK_TYPES] },
          reason: { type: ["string", "null"] },
          startTime: { type: "string", format: "date-time" },
          endTime: { type: ["string", "null"], format: "date-time" },
          durationSeconds: { type: "integer", example: 300 },
        },
      },
      DutyShift: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          accountId: { type: "string", format: "uuid" },
          dutyDate: { type: "string", format: "date", example: "2026-12-28" },
          status: { type: "string", enum: [...DUTY_SHIFT_STATUSES] },
          startTime: { type: "string", format: "date-time" },
          endTime: { type: ["string", "null"], format: "date-time" },
          totalBreakSeconds: { type: "integer", example: 0 },
          totalWorkingSeconds: { type: "integer", example: 644 },
          liveWorkingSeconds: { type: "integer", example: 644 },
          liveBreakSeconds: { type: "integer", example: 0 },
          workingFormatted: { type: "string", example: "00h 10m" },
          breakFormatted: { type: "string", example: "00h 00m" },
          startNote: { type: ["string", "null"] },
          endNote: { type: ["string", "null"] },
          activeBreak: {
            oneOf: [{ $ref: "#/components/schemas/DutyBreak" }, { type: "null" }],
          },
          breaks: {
            type: "array",
            items: { $ref: "#/components/schemas/DutyBreak" },
          },
        },
      },
      DailyDutySummary: {
        type: "object",
        properties: {
          dutyDate: { type: "string", format: "date", example: "2026-12-28" },
          attendanceStatus: {
            type: "string",
            enum: ["Present", "Absent"],
            example: "Present",
          },
          totalWorkingSeconds: { type: "integer", example: 644 },
          totalBreakSeconds: { type: "integer", example: 0 },
          workingFormatted: { type: "string", example: "00h 10m" },
          breakFormatted: { type: "string", example: "00h 00m" },
          timerFormatted: { type: "string", example: "00:10:44" },
          shiftsCount: { type: "integer", example: 1 },
          firstStartTime: { type: ["string", "null"], format: "date-time" },
          lastEndTime: { type: ["string", "null"], format: "date-time" },
        },
      },
      DutyStatusDashboard: {
        type: "object",
        properties: {
          dutyStatus: {
            type: "string",
            enum: ["ON_DUTY", "ON_BREAK", "OFF_DUTY"],
            example: "ON_DUTY",
          },
          isOnDuty: { type: "boolean", example: true },
          isOnBreak: { type: "boolean", example: false },
          attendanceStatus: {
            type: "string",
            enum: ["Present", "Absent"],
            example: "Present",
          },
          dutyDate: { type: "string", format: "date", example: "2026-12-28" },
          serverTime: { type: "string", format: "date-time" },
          activeShift: {
            oneOf: [{ $ref: "#/components/schemas/DutyShift" }, { type: "null" }],
          },
          todaySummary: { $ref: "#/components/schemas/DailyDutySummary" },
          todayShifts: {
            type: "array",
            items: { $ref: "#/components/schemas/DutyShift" },
          },
        },
      },
      DutyHistoryDay: {
        allOf: [
          { $ref: "#/components/schemas/DailyDutySummary" },
          {
            type: "object",
            properties: {
              shifts: {
                type: "array",
                items: { $ref: "#/components/schemas/DutyShift" },
              },
            },
          },
        ],
      },
      ErrorResponse: {
        type: "object",
        properties: {
          status: { type: "string", example: "error" },
          error: {
            type: "string",
            example: "SESSION_REVOKED",
            description:
              "Optional machine-readable error code (e.g. `SESSION_REVOKED`, `SESSION_LOGGED_OUT`)",
          },
          message: { type: "string", example: "Validation failed" },
          details: {
            type: "object",
            additionalProperties: { type: "string" },
          },
        },
      },
    },
  },
} as const;

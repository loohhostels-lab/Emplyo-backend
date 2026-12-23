import { DEPARTMENTS, EMPLOYMENT_TYPES } from "../db/schemas/account.schema.ts";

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
    description: "Designation / Role (`role` is also accepted as an alias on write requests)",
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

/**
 * OpenAPI 3.1 specification rendered by Scalar at `/docs` and served at `/openapi.json`.
 */
export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "Emplyo Backend API",
    version: "1.0.0",
    description:
      "REST API for Emplyo built with Bun, Express 5, Drizzle ORM, and Neon PostgreSQL.",
  },
  servers: [
    {
      url: "/",
      description: "Current server",
    },
  ],
  tags: [
    { name: "System", description: "Server and database health checks" },
    { name: "Accounts", description: "Employee account CRUD operations" },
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
    "/api/v1/create-account": {
      post: {
        tags: ["Accounts"],
        summary: "Create account",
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
            description: "Account created successfully",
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
          "409": {
            description: "Duplicate email or employeeId",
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
              "Case-insensitive match against name, email, employeeId, or designation",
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
          "404": {
            description: "Account not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "409": {
            description: "Duplicate email or employeeId",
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
          "404": {
            description: "Account not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "409": {
            description: "Duplicate email or employeeId",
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
  },
  components: {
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
      ErrorResponse: {
        type: "object",
        properties: {
          status: { type: "string", example: "error" },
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

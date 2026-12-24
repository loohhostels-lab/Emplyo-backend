import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { AppError } from "./appError.ts";

const fallbackSecrets = {
  access: randomBytes(32).toString("hex"),
  refresh: randomBytes(32).toString("hex"),
};

let warnedAccess = false;
let warnedRefresh = false;

function getSecretKey(kind: "access" | "refresh"): Uint8Array {
  const envKey =
    kind === "access"
      ? process.env.JWT_ACCESS_SECRET
      : process.env.JWT_REFRESH_SECRET;

  if (envKey && envKey.trim().length > 0) {
    return new TextEncoder().encode(envKey.trim());
  }

  if (kind === "access" && !warnedAccess) {
    warnedAccess = true;
    console.warn(
      "[auth] JWT_ACCESS_SECRET is not set; using temporary runtime secret. Set JWT_ACCESS_SECRET in production.",
    );
  }
  if (kind === "refresh" && !warnedRefresh) {
    warnedRefresh = true;
    console.warn(
      "[auth] JWT_REFRESH_SECRET is not set; using temporary runtime secret. Set JWT_REFRESH_SECRET in production.",
    );
  }

  return new TextEncoder().encode(fallbackSecrets[kind]);
}

export const ACCESS_TOKEN_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN?.trim() || "1m";
export const REFRESH_TOKEN_EXPIRES_IN =
  process.env.JWT_REFRESH_EXPIRES_IN?.trim() || "30d";

export interface AuthTokenPayload {
  sub: string;
  sessionId: string;
  number: string;
  type: "access" | "refresh";
}

async function signToken(
  payload: AuthTokenPayload,
  expiresIn: string,
): Promise<string> {
  return new SignJWT({
    sessionId: payload.sessionId,
    number: payload.number,
    type: payload.type,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getSecretKey(payload.type));
}

export async function signAccessToken(input: {
  accountId: string;
  sessionId: string;
  number: string;
}): Promise<string> {
  return signToken(
    {
      sub: input.accountId,
      sessionId: input.sessionId,
      number: input.number,
      type: "access",
    },
    ACCESS_TOKEN_EXPIRES_IN,
  );
}

export async function signRefreshToken(input: {
  accountId: string;
  sessionId: string;
  number: string;
}): Promise<string> {
  return signToken(
    {
      sub: input.accountId,
      sessionId: input.sessionId,
      number: input.number,
      type: "refresh",
    },
    REFRESH_TOKEN_EXPIRES_IN,
  );
}

async function verifyToken(
  token: string,
  expectedType: "access" | "refresh",
): Promise<AuthTokenPayload> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(expectedType));
    const sub = typeof payload.sub === "string" ? payload.sub : null;
    const sessionId =
      typeof payload.sessionId === "string" ? payload.sessionId : null;
    const number = typeof payload.number === "string" ? payload.number : null;
    const type = payload.type;

    if (!sub || !sessionId || !number || type !== expectedType) {
      throw new AppError(401, "Invalid authentication token");
    }

    return { sub, sessionId, number, type: expectedType };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(401, "Invalid or expired authentication token");
  }
}

export function verifyAccessToken(token: string): Promise<AuthTokenPayload> {
  return verifyToken(token, "access");
}

export function verifyRefreshToken(token: string): Promise<AuthTokenPayload> {
  return verifyToken(token, "refresh");
}

/**
 * Computes a SHA-256 hex digest for storing refresh tokens safely in the database.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Parses a duration string like `30d`, `12h`, `15m`, or `60s` into a future Date.
 */
export function getRefreshExpiryDate(
  duration: string = REFRESH_TOKEN_EXPIRES_IN,
): Date {
  const match = /^(\d+)\s*([smhd])$/i.exec(duration.trim());
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  if (!match) {
    return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  }

  const amount = Number(match[1]);
  const unit = match[2]!.toLowerCase();
  const ms = amount * (multipliers[unit] ?? 24 * 60 * 60 * 1000);
  return new Date(Date.now() + ms);
}

import type { Request, Response } from "express";
import {
  createAccountWithSession,
  deleteAccount,
  getAccountById,
  getAllAccounts,
  updateAccount,
} from "../services/account.service.ts";
import {
  parseAccountFilters,
  parseAccountId,
  validateCreateAccount,
  validateUpdateAccount,
} from "../utils/accountValidation.ts";
import { extractSessionClientMeta } from "./auth.controller.ts";

/**
 * Creates a new account and returns access & refresh tokens (`POST /api/v1/create-account`).
 */
export async function createAccountHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = validateCreateAccount(req.body);
  const result = await createAccountWithSession(
    input,
    extractSessionClientMeta(req),
  );
  res.status(201).json({
    status: "ok",
    message: "Account created successfully",
    data: result,
  });
}

/**
 * Lists accounts with optional filtering (`GET /api/v1/accounts`).
 */
export async function getAccountsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const filters = parseAccountFilters(req.query as Record<string, unknown>);
  const accounts = await getAllAccounts(filters);
  res.status(200).json({
    status: "ok",
    count: accounts.length,
    data: accounts,
  });
}

/**
 * Fetches a single account by ID (`GET /api/v1/accounts/:id`).
 */
export async function getAccountByIdHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const id = parseAccountId(req.params.id);
  const account = await getAccountById(id);
  res.status(200).json({
    status: "ok",
    data: account,
  });
}

/**
 * Updates an account by ID (`PUT /api/v1/update-account/:id` and `PATCH /api/v1/update-account/:id`).
 */
export async function updateAccountHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const id = parseAccountId(req.params.id);
  const input = validateUpdateAccount(req.body);
  const account = await updateAccount(id, input);
  res.status(200).json({
    status: "ok",
    message: "Account updated successfully",
    data: account,
  });
}

/**
 * Deletes an account by ID (`DELETE /api/v1/delete-account/:id`).
 */
export async function deleteAccountHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const id = parseAccountId(req.params.id);
  const deleted = await deleteAccount(id);
  res.status(200).json({
    status: "ok",
    message: "Account deleted successfully",
    data: deleted,
  });
}

import { Router } from "express";
import {
  createAccountHandler,
  deleteAccountHandler,
  getAccountByIdHandler,
  getAccountsHandler,
  updateAccountHandler,
} from "../../controllers/account.controller.ts";
import { requireAuth } from "../../middleware/auth.middleware.ts";

const router = Router();

router.post("/create-account", createAccountHandler);
router.get("/accounts", requireAuth, getAccountsHandler);
router.get("/accounts/:id", requireAuth, getAccountByIdHandler);
router.put("/update-account/:id", requireAuth, updateAccountHandler);
router.patch("/update-account/:id", requireAuth, updateAccountHandler);
router.delete("/delete-account/:id", requireAuth, deleteAccountHandler);

export default router;

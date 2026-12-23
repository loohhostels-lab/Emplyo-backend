import { Router } from "express";
import {
  createAccountHandler,
  deleteAccountHandler,
  getAccountByIdHandler,
  getAccountsHandler,
  updateAccountHandler,
} from "../controllers/account.controller.ts";

const router = Router();

router.get("/", getAccountsHandler);
router.get("/:id", getAccountByIdHandler);
router.post("/", createAccountHandler);
router.put("/:id", updateAccountHandler);
router.patch("/:id", updateAccountHandler);
router.delete("/:id", deleteAccountHandler);

export default router;

import { Router } from "express";
import {
  createAccountHandler,
  deleteAccountHandler,
  getAccountByIdHandler,
  getAccountsHandler,
  updateAccountHandler,
} from "../../controllers/account.controller.ts";

const router = Router();

router.post("/create-account", createAccountHandler);
router.get("/accounts", getAccountsHandler);
router.get("/accounts/:id", getAccountByIdHandler);
router.put("/update-account/:id", updateAccountHandler);
router.patch("/update-account/:id", updateAccountHandler);
router.delete("/delete-account/:id", deleteAccountHandler);

export default router;

import { Router } from "express";
import { getAdminAppUsageHandler } from "../../controllers/appUsage.controller.ts";
import {
  requireAdminOrManager,
  requireAuth,
} from "../../middleware/auth.middleware.ts";

const router = Router();

router.get(
  "/admin/duty/app-usage",
  requireAuth,
  requireAdminOrManager,
  getAdminAppUsageHandler,
);

export default router;

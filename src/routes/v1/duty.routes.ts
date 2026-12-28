import { Router } from "express";
import {
  getAppUsageHandler,
  getAppUsageHistoryHandler,
  syncAppUsageHandler,
} from "../../controllers/appUsage.controller.ts";
import {
  dutyOffHandler,
  dutyOnHandler,
  endBreakHandler,
  getDutyHistoryHandler,
  getDutyStatusHandler,
  logBreakHandler,
  startBreakHandler,
} from "../../controllers/duty.controller.ts";
import { requireAuth } from "../../middleware/auth.middleware.ts";

const router = Router();

router.use(requireAuth);

router.get("/duty/status", getDutyStatusHandler);
router.post("/duty/on", dutyOnHandler);
router.post("/duty/off", dutyOffHandler);
router.post("/duty/break/start", startBreakHandler);
router.post("/duty/break/end", endBreakHandler);
router.post("/duty/break/log", logBreakHandler);
router.get("/duty/history", getDutyHistoryHandler);

router.post("/duty/app-usage/sync", syncAppUsageHandler);
router.get("/duty/app-usage", getAppUsageHandler);
router.get("/duty/app-usage/history", getAppUsageHistoryHandler);

export default router;

import { Router } from "express";
import {
  loginHandler,
  logoutHandler,
  meHandler,
  refreshTokenHandler,
} from "../../controllers/auth.controller.ts";
import { requireAuth } from "../../middleware/auth.middleware.ts";

const router = Router();

router.post("/auth/login", loginHandler);
router.post("/auth/refresh", refreshTokenHandler);
router.get("/auth/me", requireAuth, meHandler);
router.post("/auth/logout", requireAuth, logoutHandler);

export default router;

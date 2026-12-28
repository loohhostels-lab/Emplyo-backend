import { Router } from "express";
import accountRoutes from "./account.routes.ts";
import authRoutes from "./auth.routes.ts";
import dutyRoutes from "./duty.routes.ts";

const v1Router = Router();

v1Router.use(authRoutes);
v1Router.use(accountRoutes);
v1Router.use(dutyRoutes);

export default v1Router;

import { Router } from "express";
import accountRoutes from "./account.routes.ts";
import authRoutes from "./auth.routes.ts";

const v1Router = Router();

v1Router.use(authRoutes);
v1Router.use(accountRoutes);

export default v1Router;

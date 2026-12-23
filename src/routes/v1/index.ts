import { Router } from "express";
import accountRoutes from "./account.routes.ts";

const v1Router = Router();

v1Router.use(accountRoutes);

export default v1Router;

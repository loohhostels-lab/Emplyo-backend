import "dotenv/config";
import { Scalar } from "@scalar/express-api-reference";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import morgan from "morgan";
import {
  checkDatabaseConnection,
  ensureAccountsSchema,
} from "./src/config/db.ts";
import { openApiSpec } from "./src/docs/openapi.ts";
import { errorHandler, notFoundHandler } from "./src/middleware/errorHandler.ts";
import v1Routes from "./src/routes/v1/index.ts";

export const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(helmet());
app.use(cors());
app.use(morgan("dev"));
app.use(express.json({ limit: "512kb" }));

app.get("/", (_req: Request, res: Response) => {
  res.json({ status: "ok", message: "Emplyo Backend is running" });
});

app.get("/health", async (_req: Request, res: Response) => {
  try {
    await checkDatabaseConnection();
    res.status(200).json({
      status: "ok",
      database: "connected",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check database error:", error);
    res.status(503).json({
      status: "error",
      database: "disconnected",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  }
});

app.get("/openapi.json", (_req: Request, res: Response) => {
  res.json(openApiSpec);
});

app.use(
  "/docs",
  (_req: Request, res: Response, next: NextFunction) => {
    // Scalar loads its standalone bundle from jsDelivr CDN and uses inline config/styles.
    res.removeHeader("Content-Security-Policy");
    next();
  },
  Scalar({
    url: "/openapi.json",
    pageTitle: "Emplyo Backend API Docs",
  }),
);

app.use("/api/v1", v1Routes);

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer(): Promise<void> {
  try {
    await checkDatabaseConnection();
    await ensureAccountsSchema();
    console.log("Database connected and schema verified");
  } catch (error) {
    console.error("Failed to initialize database:", error);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running on http://0.0.0.0:${PORT}`);
  });
}

if (import.meta.main) {
  void startServer();
}

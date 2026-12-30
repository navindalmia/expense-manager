// src/app.ts
import express from "express";
import cors from "cors";
import helmet from "helmet";
import expenseRoutes from "./routes/expenseRoutes";
import groupRoutes from "./routes/groupRoutes";
import authRoutes from "./routes/authRoutes";
import categoryRoutes from "./routes/categoryRoutes";
import currencyRoutes from "./routes/currencyRoutes";
import themeRoutes from "./routes/themeRoutes";
import labelRoutes from "./routes/labelRoutes";
import internalRoutes from "./routes/internalRoutes"; // Internal/test endpoints
import { errorHandler } from "./middlewares/errorHandler"; 
import { rateLimitApi } from "./middlewares/rateLimitMiddleware";
import { i18nMiddleware } from "./middlewares/i18nMiddleware";
import { buildCorsOptions } from "./config/cors";
import { areInternalRoutesEnabled } from "./config/env";
import { resolveTrustProxy } from "./config/clientIp";
import "./types/express"; // Import JWT type extensions

const app = express();

// Trust proxy: the number of reverse proxies in front of the app (Render, and
// Cloudflare if present). Validated in config/clientIp.ts; default is 1 hop in
// production and 0 elsewhere so a client cannot spoof X-Forwarded-For.
app.set("trust proxy", resolveTrustProxy());

// Middleware
app.use(helmet());
app.use(cors(buildCorsOptions()));
app.use(i18nMiddleware); // Language detection middleware added here
// General rate limit: before body parsing so rejected requests cost little; the
// health check at "/" is outside /api and is never limited.
app.use("/api", rateLimitApi);
app.use(express.json());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/currencies", currencyRoutes);
app.use("/api/themes", themeRoutes);
app.use("/api/labels", labelRoutes);

// Internal/Test routes: non-production AND explicit ENABLE_INTERNAL_ROUTES=true
if (areInternalRoutesEnabled()) {
  app.use("/api/internal", internalRoutes);
}

// Health check
app.get("/", (req, res) => res.send("Expense Manager API running "));

// Error handling (fallback)
// app.use((err: any, req: any, res: any, next: any) => {
//   console.error("Unhandled error:", err);
//   res.status(500).json({ error: "Internal Server Error" });
// });
app.use(errorHandler);

export default app;

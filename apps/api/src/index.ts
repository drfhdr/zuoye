import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";

import { createAdminRoutes } from "./admin/routes.js";
import { authTrustedOrigins, createModeioAuth } from "./auth/modeio-auth.js";
import {
  createDrizzleSessionAccountResolver,
  createSessionGuard
} from "./auth/session-guard.js";
import { loadConfig } from "./config.js";
import { createConsoleRoutes } from "./console/routes.js";
import { createDatabase } from "./db/client.js";
import { startMaintenanceLoop } from "./platform/maintenance.js";
import { createRedactionRoutes } from "./redactions/service.js";
import { createObjectStorage } from "./storage/s3.js";

const config = loadConfig();
const database = createDatabase(config);
const storage = createObjectStorage(config);
const modeioAuth = createModeioAuth(config, database);
const sessionGuard = createSessionGuard({
  config,
  getSession: async (headers) => modeioAuth.api.getSession({ headers }),
  resolveAccountForUser: createDrizzleSessionAccountResolver(database)
});
const adminRoutes = createAdminRoutes(config, database, sessionGuard);
const consoleRoutes = createConsoleRoutes(config, database, sessionGuard);
const redactions = createRedactionRoutes(config, database, storage);

startMaintenanceLoop(config, database);

const app = new Hono();

app.get("/health", (c) =>
  c.json({
    status: "ok",
    service: "modeio-api"
  })
);

const trustedAuthOrigins = new Set(authTrustedOrigins(config));

app.use(
  "/auth/*",
  cors({
    origin: (origin) => (trustedAuthOrigins.has(origin) ? origin : null),
    credentials: true,
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type"]
  })
);

app.all("/auth/*", (c) => modeioAuth.handler(c.req.raw));

app.post("/v1/redactions", redactions.create);
app.get("/v1/redactions/:job_id", redactions.get);
app.get("/v1/redactions/:job_id/download", redactions.download);

app.get("/console/overview", consoleRoutes.overview);
app.get("/console/api-keys", consoleRoutes.listApiKeys);
app.post("/console/api-keys", consoleRoutes.createApiKey);
app.post("/console/api-keys/:api_key_id/disable", consoleRoutes.disableApiKey);
app.get("/console/redaction-jobs", consoleRoutes.listRedactionJobs);
app.get("/console/redaction-jobs/:job_id", consoleRoutes.getRedactionJob);
app.get("/console/usage", consoleRoutes.listUsage);
app.get("/console/usage/summary", consoleRoutes.usageSummary);
app.get("/console/ledger", consoleRoutes.listLedger);
app.get("/console/integrations/dify-redact", consoleRoutes.difyRedactIntegration);

app.get("/admin/overview", adminRoutes.overview);
app.get("/admin/accounts", adminRoutes.listAccounts);
app.get("/admin/accounts/:account_id", adminRoutes.getAccount);
app.get("/admin/api-keys", adminRoutes.listApiKeys);
app.get("/admin/redaction-jobs", adminRoutes.listRedactionJobs);
app.get("/admin/redaction-jobs/:job_id", adminRoutes.getRedactionJob);
app.get("/admin/usage", adminRoutes.listUsage);
app.get("/admin/usage/summary", adminRoutes.usageSummary);
app.get("/admin/ledger", adminRoutes.listLedger);

serve(
  {
    fetch: app.fetch,
    port: config.port
  },
  (info) => {
    console.log(`ModeIO API listening on http://localhost:${info.port}`);
  }
);

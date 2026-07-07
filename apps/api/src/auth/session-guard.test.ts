import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono, type Context } from "hono";

import type { ApiConfig } from "../config.js";
import { DEV_SESSION } from "./dev-session.js";
import { createSessionGuard, type AuthSessionResult } from "./session-guard.js";

const config = (overrides: Partial<ApiConfig> = {}): ApiConfig =>
  ({
    appEnv: "test",
    apiPublicBaseUrl: "http://localhost:8787",
    betterAuthSecret: "test-secret",
    betterAuthTrustedOrigins: [],
    betterAuthUrl: "http://localhost:8787",
    databaseUrl: "postgres://modeio:modeio@localhost:5432/modeio",
    downloadTokenSecret: "test-download-secret",
    maintenanceIntervalSeconds: 30,
    objectStorageEndpoint: "http://localhost:9000",
    objectStorageRegion: "local",
    objectStorageBucket: "modeio-dev",
    objectStorageAccessKeyId: "access",
    objectStorageSecretAccessKey: "secret",
    port: 8787,
    ...overrides
  }) as ApiConfig;

const contextFor = async (
  path = "/console/overview",
  headers: HeadersInit = {}
): Promise<Context> => {
  const app = new Hono();
  let captured: Context | null = null;
  app.use("*", async (c) => {
    captured = c;
    return c.text("ok");
  });
  await app.request(new Request(`http://localhost:8787${path}`, { headers }));
  if (!captured) {
    throw new Error("Context was not captured");
  }
  return captured;
};

const realSession = (userId: string): AuthSessionResult => ({
  session: {
    id: "session_1",
    userId
  },
  user: {
    id: userId,
    email: "owner@example.com",
    staff: false
  }
});

test("console guard prefers real session over local dev fallback", async () => {
  const guard = createSessionGuard({
    config: config(),
    getSession: async () => realSession("usr_real"),
    resolveAccountForUser: async () => ({
      accountId: "acct_real",
      tenantId: "tnt_real",
      userId: "usr_real",
      staffRole: false
    })
  });

  const c = await contextFor();
  const session = await guard.requireConsoleSession(c, "req_1");

  assert.deepEqual(session, {
    accountId: "acct_real",
    tenantId: "tnt_real",
    userId: "usr_real",
    staffRole: false
  });
});

test("console guard falls back to dev session in local development", async () => {
  const guard = createSessionGuard({
    config: config(),
    getSession: async () => null,
    resolveAccountForUser: async () => null
  });

  const c = await contextFor();
  const session = await guard.requireConsoleSession(c, "req_1");

  assert.deepEqual(session, DEV_SESSION);
});

test("console guard rejects unauthenticated requests outside local development", async () => {
  const guard = createSessionGuard({
    config: config({
      appEnv: "preview",
      apiPublicBaseUrl: "https://staging.modeio.example"
    }),
    getSession: async () => null,
    resolveAccountForUser: async () => null
  });

  const c = await contextFor();
  const result = await guard.requireConsoleSession(c, "req_1");

  assert.ok(result instanceof Response);
  assert.equal(result.status, 401);
  assert.equal((await result.json()).code, "UNAUTHENTICATED");
});

test("console guard rejects real session when no account is linked", async () => {
  const guard = createSessionGuard({
    config: config(),
    getSession: async () => realSession("usr_orphan"),
    resolveAccountForUser: async () => null
  });

  const c = await contextFor();
  const result = await guard.requireConsoleSession(c, "req_1");

  assert.ok(result instanceof Response);
  assert.equal(result.status, 403);
  assert.equal((await result.json()).code, "ACCOUNT_NOT_LINKED");
});

test("admin guard rejects real non-staff sessions", async () => {
  const guard = createSessionGuard({
    config: config(),
    getSession: async () => realSession("usr_real"),
    resolveAccountForUser: async () => ({
      accountId: "acct_real",
      tenantId: "tnt_real",
      userId: "usr_real",
      staffRole: false
    })
  });

  const c = await contextFor("/admin/overview");
  const result = await guard.requireAdminSession(c, "req_1");

  assert.ok(result instanceof Response);
  assert.equal(result.status, 403);
  assert.equal((await result.json()).code, "FORBIDDEN");
});

test("admin guard allows real staff sessions", async () => {
  const guard = createSessionGuard({
    config: config(),
    getSession: async () => ({
      session: {
        id: "session_1",
        userId: "usr_staff"
      },
      user: {
        id: "usr_staff",
        email: "staff@example.com",
        staff: true
      }
    }),
    resolveAccountForUser: async () => ({
      accountId: "acct_staff",
      tenantId: "tnt_staff",
      userId: "usr_staff",
      staffRole: true
    })
  });

  const c = await contextFor("/admin/overview");
  const session = await guard.requireAdminSession(c, "req_1");

  assert.deepEqual(session, {
    accountId: "acct_staff",
    tenantId: "tnt_staff",
    userId: "usr_staff",
    staffRole: true
  });
});

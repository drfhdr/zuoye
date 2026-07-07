import assert from "node:assert/strict";
import { test } from "node:test";

import type { ApiConfig } from "../config.js";
import { isDevSessionEnabled } from "./dev-session.js";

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

test("dev session fallback is disabled in live", () => {
  assert.equal(
    isDevSessionEnabled(
      config({
        appEnv: "live",
        apiPublicBaseUrl: "http://localhost:8787"
      })
    ),
    false
  );
});

test("dev session fallback remains enabled for local hosts", () => {
  assert.equal(
    isDevSessionEnabled(
      config({
        appEnv: "preview",
        apiPublicBaseUrl: "http://localhost:8787"
      })
    ),
    true
  );
});

test("dev session fallback is disabled for non-local public hosts even in test", () => {
  assert.equal(
    isDevSessionEnabled(
      config({
        appEnv: "test",
        apiPublicBaseUrl: "https://staging.modeio.example"
      })
    ),
    false
  );
});

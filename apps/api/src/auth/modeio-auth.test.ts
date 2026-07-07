import assert from "node:assert/strict";
import { test } from "node:test";

import type { ApiConfig } from "../config.js";
import { authTrustedOrigins } from "./modeio-auth.js";

const config = (
  overrides: Partial<ApiConfig> & { betterAuthTrustedOrigins?: string[] } = {}
): ApiConfig =>
  ({
    appEnv: "test",
    apiPublicBaseUrl: "https://api.modeio.example",
    betterAuthSecret: "test-secret",
    betterAuthTrustedOrigins: [],
    betterAuthUrl: "https://api.modeio.example",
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

test("auth trusted origins include configured web origins", () => {
  assert.deepEqual(
    authTrustedOrigins(
      config({
        betterAuthTrustedOrigins: [
          "https://console.modeio.example",
          "https://console.modeio.example/login"
        ]
      })
    ),
    ["https://api.modeio.example", "https://console.modeio.example"]
  );
});

test("auth trusted origins include local web ports only for local API hosts", () => {
  assert.deepEqual(
    authTrustedOrigins(
      config({
        apiPublicBaseUrl: "http://[::1]:8787",
        betterAuthUrl: "http://[::1]:8787"
      })
    ),
    [
      "http://[::1]:8787",
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:3002",
      "http://localhost:3003"
    ]
  );
});

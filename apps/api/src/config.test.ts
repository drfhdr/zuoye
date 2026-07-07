import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { loadConfig } from "./config.js";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

const setRequiredEnv = () => {
  process.env.APP_ENV = "test";
  process.env.API_PUBLIC_BASE_URL = "http://localhost:8787";
  process.env.BETTER_AUTH_SECRET = "test-secret";
  process.env.BETTER_AUTH_URL = "http://localhost:8787";
  process.env.DATABASE_URL = "postgres://modeio:modeio@localhost:5432/modeio";
  process.env.DOWNLOAD_TOKEN_SECRET = "test-download-secret";
  process.env.OBJECT_STORAGE_ENDPOINT = "http://localhost:9000";
  process.env.OBJECT_STORAGE_REGION = "local";
  process.env.OBJECT_STORAGE_BUCKET = "modeio-dev";
  process.env.OBJECT_STORAGE_ACCESS_KEY_ID = "access";
  process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY = "secret";
};

test("loadConfig parses comma-separated Better Auth trusted origins", () => {
  setRequiredEnv();
  process.env.BETTER_AUTH_TRUSTED_ORIGINS =
    " https://console.modeio.example,https://admin.modeio.example,, ";

  const config = loadConfig();

  assert.deepEqual(config.betterAuthTrustedOrigins, [
    "https://console.modeio.example",
    "https://admin.modeio.example"
  ]);
});

test("loadConfig falls back to API_PUBLIC_BASE_URL when BETTER_AUTH_URL is unset", () => {
  setRequiredEnv();
  delete process.env.BETTER_AUTH_URL;

  const config = loadConfig();

  assert.equal(config.betterAuthUrl, "http://localhost:8787");
});

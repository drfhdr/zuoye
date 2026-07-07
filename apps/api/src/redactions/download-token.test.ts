import assert from "node:assert/strict";
import { test } from "node:test";

import type { ApiConfig } from "../config.js";
import {
  buildDownloadUrl,
  signDownloadToken,
  verifyDownloadToken
} from "./download-token.js";

const SECRET = "test-download-secret";
const EXPIRES_AT = new Date("2026-06-24T12:00:00Z");

test("签名 token 验证通过", () => {
  const token = signDownloadToken(SECRET, "redact_job_1", EXPIRES_AT);

  assert.equal(verifyDownloadToken(SECRET, "redact_job_1", EXPIRES_AT, token), true);
});

test("篡改 token 验证失败", () => {
  const token = signDownloadToken(SECRET, "redact_job_1", EXPIRES_AT);

  assert.equal(
    verifyDownloadToken(SECRET, "redact_job_1", EXPIRES_AT, `${token}x`),
    false
  );
  assert.equal(verifyDownloadToken(SECRET, "redact_job_2", EXPIRES_AT, token), false);
  assert.equal(
    verifyDownloadToken("other-secret", "redact_job_1", EXPIRES_AT, token),
    false
  );
});

test("缺少过期时间时不签发也不通过", () => {
  assert.equal(verifyDownloadToken(SECRET, "redact_job_1", null, "anything"), false);
});

test("buildDownloadUrl 携带 token", () => {
  const config = {
    apiPublicBaseUrl: "http://localhost:8787",
    downloadTokenSecret: SECRET
  } as ApiConfig;

  const url = buildDownloadUrl(config, "redact_job_1", EXPIRES_AT);
  const expectedToken = signDownloadToken(SECRET, "redact_job_1", EXPIRES_AT);

  assert.equal(
    url,
    `http://localhost:8787/v1/redactions/redact_job_1/download?token=${expectedToken}`
  );
});

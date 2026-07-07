import assert from "node:assert/strict";
import { test } from "node:test";

import { makeRedactionJobRow as makeJob, testConfig as config } from "../testing/fixtures.js";
import { signDownloadToken } from "./download-token.js";
import { serializeCreateResponse, serializeJob } from "./presenter.js";

test("所有状态都返回 created_at", () => {
  const serialized = serializeJob(config, makeJob());

  assert.equal(serialized.created_at, "2026-06-23T12:00:00.000Z");
  assert.equal(serialized.status, "queued");
  assert.equal((serialized as { retry_after_seconds?: number }).retry_after_seconds, 2);
});

test("completed 返回带签名 token 的 download_url", () => {
  const outputExpiresAt = new Date("2026-06-24T12:00:00Z");
  const serialized = serializeJob(
    config,
    makeJob({
      status: "completed",
      outputObjectKey: "redactions/tnt_dev/redact_job_1/output",
      outputFilename: "note.redacted.txt",
      outputMimeType: "text/plain",
      outputSizeBytes: 42,
      outputExpiresAt,
      completedAt: new Date("2026-06-23T12:01:00Z")
    })
  ) as { output_file?: { download_url: string } };

  const expectedToken = signDownloadToken(
    config.downloadTokenSecret,
    "redact_job_1",
    outputExpiresAt
  );
  assert.equal(
    serialized.output_file?.download_url,
    `http://localhost:8787/v1/redactions/redact_job_1/download?token=${expectedToken}`
  );
});

test("failed 返回 error 且不返回 output_file", () => {
  const serialized = serializeJob(
    config,
    makeJob({
      status: "failed",
      errorJson: {
        type: "https://docs.modeio.com/errors/redaction-failed",
        title: "Redaction failed",
        status: 500,
        detail: "文档处理失败。",
        code: "REDACTION_FAILED",
        request_id: "req_1",
        retryable: true
      }
    })
  ) as { error?: { code: string }; output_file?: unknown };

  assert.equal(serialized.error?.code, "REDACTION_FAILED");
  assert.equal(serialized.output_file, undefined);
});

test("expired 只返回基础字段", () => {
  const serialized = serializeJob(config, makeJob({ status: "expired" })) as Record<
    string,
    unknown
  >;

  assert.equal(serialized.status, "expired");
  assert.equal(serialized.output_file, undefined);
  assert.equal(serialized.retry_after_seconds, undefined);
});

test("create response 保持 queued 快照语义", () => {
  const serialized = serializeCreateResponse(makeJob({ status: "completed" }));

  assert.equal(serialized.status, "queued");
  assert.equal(serialized.job_id, "redact_job_1");
});

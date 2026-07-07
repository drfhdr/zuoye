import assert from "node:assert/strict";
import { test } from "node:test";
import type { ValidateFunction } from "ajv/dist/2020.js";

import type {
  accounts,
  creditLedgerEntries,
  usageRecords
} from "../db/schema.js";
import {
  mapAccountSummary,
  mapConsoleApiKey,
  mapConsoleLedgerEntry,
  mapConsoleRedactionJobDetail,
  mapConsoleRedactionJobSummary,
  mapConsoleUsageRecord,
  mapConsoleUsageSummary
} from "../projections/responses.js";
import { usageSummaryRangeFromDays } from "../query/date-range.js";
import { serializeCreateResponse, serializeJob } from "../redactions/presenter.js";
import { makeCompletedJobRow, makeRedactionJobRow, testConfig } from "../testing/fixtures.js";
import { compileOpenApiComposite, compileOpenApiSchema } from "./public-schemas.js";

// 响应契约测试：presenter 与 projection 的输出必须符合 OpenAPI 声明的形状
// （invariants.md 第 8/9 条的机械化）。Date 对象经 JSON 序列化后校验。
const toJson = (value: unknown) => JSON.parse(JSON.stringify(value));

const assertValid = (validator: ValidateFunction, payload: unknown, label: string) => {
  const valid = validator(toJson(payload));
  assert.ok(
    valid,
    `${label} 违反契约: ${JSON.stringify(validator.errors, null, 2)}`
  );
};

// ---- public: RedactionJob / RedactionCreateResponse ----
const redactionJobSchema = compileOpenApiSchema("openapi.yaml", "RedactionJob");
const createResponseSchema = compileOpenApiSchema("openapi.yaml", "RedactionCreateResponse");

test("presenter 各状态输出符合 public RedactionJob 契约", () => {
  const failedJob = makeRedactionJobRow({
    status: "failed",
    errorJson: {
      type: "https://docs.modeio.com/errors/redaction-failed",
      title: "Redaction failed",
      status: 500,
      detail: "文档处理失败。",
      code: "REDACTION_FAILED",
      request_id: "req_1",
      retryable: true
    },
    completedAt: new Date("2026-06-23T12:01:00Z")
  });

  assertValid(redactionJobSchema, serializeJob(testConfig, makeRedactionJobRow()), "queued job");
  assertValid(
    redactionJobSchema,
    serializeJob(testConfig, makeRedactionJobRow({ status: "processing" })),
    "processing job"
  );
  assertValid(redactionJobSchema, serializeJob(testConfig, makeCompletedJobRow()), "completed job");
  assertValid(redactionJobSchema, serializeJob(testConfig, failedJob), "failed job");
  assertValid(
    redactionJobSchema,
    serializeJob(testConfig, makeRedactionJobRow({ status: "expired" })),
    "expired job"
  );
});

test("create 响应符合 public RedactionCreateResponse 契约", () => {
  assertValid(
    createResponseSchema,
    serializeCreateResponse(makeRedactionJobRow()),
    "create response"
  );
});

// ---- internal: console/admin projection ----
const apiKeyRow = {
  apiKeyId: "key_dev",
  accountId: "acct_dev",
  tenantId: "tnt_dev",
  name: "Local smoke key",
  keyPrefix: "mk_test_localdev",
  keyHash: "hash",
  status: "active",
  lastUsedAt: new Date("2026-06-23T12:00:00Z"),
  createdAt: new Date("2026-06-23T11:00:00Z")
};

const usageRow: typeof usageRecords.$inferSelect = {
  usageRecordId: "usage_1",
  requestId: "req_1",
  jobId: "redact_job_1",
  accountId: "acct_dev",
  tenantId: "tnt_dev",
  apiKeyId: "key_dev",
  product: "redact",
  operation: "redaction",
  inputType: "text",
  inputBytes: 42,
  pageCount: null,
  extractedChars: null,
  usageUnitType: null,
  usageUnitCount: null,
  status: "completed",
  createdAt: new Date("2026-06-23T12:01:05Z")
};

const ledgerRow: typeof creditLedgerEntries.$inferSelect = {
  ledgerEntryId: "ledger_1",
  accountId: "acct_dev",
  tenantId: "tnt_dev",
  entryType: "manual_grant",
  deltaCredits: 1000,
  balanceAfter: 1000,
  sourceType: "manual_grant",
  sourceId: null,
  idempotencyKey: "manual_grant:test",
  requestId: null,
  reason: "test grant",
  metadata: null,
  createdAt: new Date("2026-06-23T12:00:00Z")
};

const accountRow: typeof accounts.$inferSelect = {
  accountId: "acct_dev",
  tenantId: "tnt_dev",
  ownerUserId: "usr_dev",
  creditBalance: 100000,
  status: "active",
  createdAt: new Date("2026-06-23T10:00:00Z")
};

test("console projection 严格符合 internal 契约（不泄漏 account 字段）", () => {
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", ["ConsoleApiKey"]),
    mapConsoleApiKey(apiKeyRow),
    "console api key"
  );
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", ["ConsoleRedactionJobSummary"]),
    mapConsoleRedactionJobSummary(testConfig, makeCompletedJobRow()),
    "console job summary"
  );
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", ["ConsoleRedactionJobDetail"]),
    mapConsoleRedactionJobDetail(testConfig, makeCompletedJobRow()),
    "console job detail"
  );
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", ["ConsoleUsageRecord"]),
    mapConsoleUsageRecord(usageRow),
    "console usage record"
  );
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", ["ConsoleCreditLedgerEntry"]),
    mapConsoleLedgerEntry(ledgerRow),
    "console ledger entry"
  );
});

test("usage summary 契约：空数据与 bigint-string 聚合行都合法", () => {
  const schema = compileOpenApiSchema("openapi.internal.yaml", "ConsoleUsageSummary");
  const now = new Date("2026-07-02T10:00:00Z");

  assertValid(
    schema,
    toJson(mapConsoleUsageSummary([], usageSummaryRangeFromDays(30, now))),
    "empty summary"
  );
  assertValid(
    schema,
    toJson(
      mapConsoleUsageSummary(
        [
          { date: "2026-07-01", jobs: 3, input_bytes: "156226" },
          { date: "2026-06-27", jobs: 2, input_bytes: 4096 }
        ],
        usageSummaryRangeFromDays(7, now)
      )
    ),
    "aggregated summary"
  );
});

test("admin usage summary 契约：全域聚合复用 usage summary 形状", () => {
  const schema = compileOpenApiSchema("openapi.internal.yaml", "ConsoleUsageSummary");
  const now = new Date("2026-07-02T10:00:00Z");

  assertValid(
    schema,
    toJson(
      mapConsoleUsageSummary(
        [
          { date: "2026-07-01", jobs: 4, input_bytes: "32768" },
          { date: "2026-07-02", jobs: 1, input_bytes: 512 }
        ],
        usageSummaryRangeFromDays(7, now)
      )
    ),
    "admin aggregated summary"
  );
});

test("list envelope 契约允许非空 next_cursor", () => {
  assertValid(
    compileOpenApiSchema("openapi.internal.yaml", "ListEnvelope"),
    { items: [], next_cursor: "opaque_cursor" },
    "list envelope with cursor"
  );
});

test("admin projection 严格符合 internal 契约（带 account 归属）", () => {
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", ["ConsoleApiKey", "AdminAccountProjection"]),
    mapConsoleApiKey(apiKeyRow, { includeAccount: true }),
    "admin api key"
  );
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", [
      "ConsoleRedactionJobSummary",
      "AdminAccountApiKeyProjection"
    ]),
    mapConsoleRedactionJobSummary(testConfig, makeCompletedJobRow(), {
      includeAccount: true,
      includeApiKey: true
    }),
    "admin job summary"
  );
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", [
      "ConsoleRedactionJobDetail",
      "AdminAccountApiKeyProjection"
    ]),
    mapConsoleRedactionJobDetail(testConfig, makeCompletedJobRow(), {
      includeAccount: true,
      includeApiKey: true
    }),
    "admin job detail"
  );
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", [
      "ConsoleUsageRecord",
      "AdminAccountApiKeyProjection"
    ]),
    mapConsoleUsageRecord(usageRow, { includeAccount: true, includeApiKey: true }),
    "admin usage record"
  );
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", [
      "ConsoleCreditLedgerEntry",
      "AdminAccountProjection"
    ]),
    mapConsoleLedgerEntry(ledgerRow, { includeAccount: true }),
    "admin ledger entry"
  );
  assertValid(
    compileOpenApiComposite("openapi.internal.yaml", ["AdminAccountSummary"]),
    mapAccountSummary(accountRow),
    "admin account summary"
  );
});

test("console projection 泄漏 account 字段时被契约拒绝", () => {
  const validator = compileOpenApiComposite("openapi.internal.yaml", ["ConsoleApiKey"]);
  const leaked = { ...mapConsoleApiKey(apiKeyRow), account_id: "acct_dev" };

  assert.equal(validator(toJson(leaked)), false);
});

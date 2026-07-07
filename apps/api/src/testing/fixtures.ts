import type { ApiConfig } from "../config.js";
import type { RedactionJobRow } from "../db/schema.js";

export const testConfig = {
  appEnv: "test",
  apiPublicBaseUrl: "http://localhost:8787",
  betterAuthSecret: "test-better-auth-secret",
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
  port: 8787
} as ApiConfig;

export const makeRedactionJobRow = (
  overrides: Partial<RedactionJobRow> = {}
): RedactionJobRow => ({
  jobId: "redact_job_1",
  requestId: "req_1",
  accountId: "acct_dev",
  tenantId: "tnt_dev",
  apiKeyId: "key_dev",
  status: "queued",
  inputSource: "text",
  inputTypeHint: null,
  inputType: "text",
  inputObjectKey: "redactions/tnt_dev/redact_job_1/input",
  inputFilename: null,
  inputSizeBytes: 42,
  effectivePolicyJson: {
    source: "modeio_default",
    version: "modeio-default-pii-v1",
    enabled_categories: [
      "email",
      "phone",
      "id_number",
      "bank_card",
      "person_name",
      "address",
      "org"
    ],
    custom_terms: []
  },
  requestMetadataJson: null,
  redactionStyle: "mask",
  attemptCount: 0,
  lockedBy: null,
  lockExpiresAt: null,
  outputObjectKey: null,
  outputFilename: null,
  outputMimeType: null,
  outputSizeBytes: null,
  outputExpiresAt: null,
  detectedCategories: [],
  redactionCount: null,
  warningsJson: [],
  errorJson: null,
  createdAt: new Date("2026-06-23T12:00:00Z"),
  updatedAt: new Date("2026-06-23T12:00:00Z"),
  completedAt: null,
  settledAt: null,
  ...overrides
});

export const makeCompletedJobRow = (
  overrides: Partial<RedactionJobRow> = {}
): RedactionJobRow =>
  makeRedactionJobRow({
    status: "completed",
    outputObjectKey: "redactions/tnt_dev/redact_job_1/output",
    outputFilename: "note.redacted.txt",
    outputMimeType: "text/plain",
    outputSizeBytes: 42,
    outputExpiresAt: new Date("2026-06-24T12:00:00Z"),
    detectedCategories: ["email"],
    redactionCount: 3,
    completedAt: new Date("2026-06-23T12:01:00Z"),
    settledAt: new Date("2026-06-23T12:01:05Z"),
    ...overrides
  });

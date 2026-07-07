import { and, eq, gt } from "drizzle-orm";

import type { ApiKeyAuthContext } from "../auth/api-key.js";
import type { createDatabase } from "../db/client.js";
import {
  redactionCreateIdempotency,
  redactionJobs,
  type RedactionJobRow
} from "../db/schema.js";
import { hashSha256, makeId } from "../ids.js";
import type { CreateInput } from "./create-input.js";

type Database = ReturnType<typeof createDatabase>;

export const IDEMPOTENCY_METHOD = "POST";
export const IDEMPOTENCY_PATH = "/v1/redactions";
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

const stableJson = (value: unknown): string => {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`)
    .join(",")}}`;
};

export const normalizeIdempotencyKey = (value: string | undefined): string | null =>
  value?.trim() || null;

export const validateIdempotencyKey = (key: string): boolean =>
  key.length >= 8 && key.length <= 255;

// metadata 不参与指纹：同一个幂等键的重试可以携带不同的审计信息，不触发冲突。
export const fingerprintCreateInput = (input: CreateInput): string =>
  hashSha256(
    stableJson({
      input_source: input.inputSource,
      input_bytes_sha256: hashSha256(input.inputBytes),
      input_size_bytes: input.inputBytes.byteLength,
      input_type: input.inputType,
      input_type_hint: input.inputTypeHint,
      effective_policy_sha256: hashSha256(stableJson(input.effectivePolicy))
    })
  );

export const findIdempotentCreate = async (
  database: Database,
  auth: ApiKeyAuthContext,
  idempotencyKey: string
):
  Promise<
    | { kind: "none" }
    | { kind: "found"; requestFingerprint: string; job: RedactionJobRow }
  > => {
  const rows = await database.db
    .select({
      requestFingerprint: redactionCreateIdempotency.requestFingerprint,
      job: redactionJobs
    })
    .from(redactionCreateIdempotency)
    .innerJoin(
      redactionJobs,
      eq(redactionJobs.jobId, redactionCreateIdempotency.jobId)
    )
    .where(
      and(
        eq(redactionCreateIdempotency.accountId, auth.accountId),
        eq(redactionCreateIdempotency.apiKeyId, auth.apiKeyId),
        eq(redactionCreateIdempotency.method, IDEMPOTENCY_METHOD),
        eq(redactionCreateIdempotency.path, IDEMPOTENCY_PATH),
        eq(redactionCreateIdempotency.idempotencyKey, idempotencyKey),
        gt(redactionCreateIdempotency.expiresAt, new Date())
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row) {
    return { kind: "none" };
  }

  return {
    kind: "found",
    requestFingerprint: row.requestFingerprint,
    job: row.job
  };
};

export const createIdempotencyRecord = (params: {
  auth: ApiKeyAuthContext;
  idempotencyKey: string;
  requestFingerprint: string;
  jobId: string;
}) => ({
  idempotencyRecordId: makeId("idem"),
  accountId: params.auth.accountId,
  tenantId: params.auth.tenantId,
  apiKeyId: params.auth.apiKeyId,
  idempotencyKey: params.idempotencyKey,
  method: IDEMPOTENCY_METHOD,
  path: IDEMPOTENCY_PATH,
  requestFingerprint: params.requestFingerprint,
  jobId: params.jobId,
  responseStatus: 202,
  expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS)
});

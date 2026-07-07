import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

import { authenticateApiKey } from "../auth/api-key.js";
import {
  isTerminalRedactionStatus,
  settleRedactionJobs
} from "../billing/settlement.js";
import type { ApiConfig } from "../config.js";
import type { createDatabase } from "../db/client.js";
import { redactionCreateIdempotency, redactionJobs } from "../db/schema.js";
import { makeId } from "../ids.js";
import { problem, problemResponse } from "../problem.js";
import type { createObjectStorage } from "../storage/s3.js";
import { MAX_INPUT_BYTES, parseCreateInput } from "./create-input.js";
import {
  createIdempotencyRecord,
  findIdempotentCreate,
  fingerprintCreateInput,
  normalizeIdempotencyKey,
  validateIdempotencyKey
} from "./idempotency.js";
import { verifyDownloadToken } from "./download-token.js";
import { findJobById, findJobForApiKey } from "./jobs.js";
import { serializeCreateResponse, serializeJob } from "./presenter.js";

type Database = ReturnType<typeof createDatabase>;
type ObjectStorage = ReturnType<typeof createObjectStorage>;

const authProblem = (c: Context, requestId: string) =>
  problemResponse(
    c,
    problem(
      requestId,
      401,
      "UNAUTHORIZED",
      "Unauthorized",
      "API Key 缺失或无效。"
    ),
    401
  );

const idempotencyKeyProblem = (c: Context, requestId: string) =>
  problemResponse(
    c,
    problem(
      requestId,
      400,
      "VALIDATION_FAILED",
      "Validation failed",
      "Idempotency-Key 必填，长度必须在 8 到 255 个字符之间。",
      false,
      [
        {
          field: "Idempotency-Key",
          code: "REQUIRED_OR_INVALID_LENGTH",
          message: "Idempotency-Key 必填，长度必须在 8 到 255 个字符之间。"
        }
      ]
    ),
    400
  );

const idempotencyConflictProblem = (c: Context, requestId: string) =>
  problemResponse(
    c,
    problem(
      requestId,
      409,
      "IDEMPOTENCY_KEY_REUSED",
      "Idempotency key reused",
      "该 Idempotency-Key 已用于不同的 Redact 创建请求。",
      false,
      [
        {
          field: "Idempotency-Key",
          code: "DIFFERENT_REQUEST",
          message: "相同 Idempotency-Key 只能重试同一个创建请求。"
        }
      ]
    ),
    409
  );

const isUniqueConstraintError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code?: unknown }).code === "23505";

// multipart 边界和 request JSON 的额外余量；超限请求在读入内存前拒绝。
const MAX_REQUEST_BYTES = MAX_INPUT_BYTES + 1024 * 1024;

const requestTooLarge = (c: Context, requestId: string) =>
  problemResponse(
    c,
    problem(
      requestId,
      413,
      "PAYLOAD_TOO_LARGE",
      "Payload too large",
      "单个输入不能超过 10 MB。"
    ),
    413
  );

const rfc5987Encode = (value: string): string =>
  encodeURIComponent(value).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );

const fallbackDownloadFilename = (filename: string): string => {
  if (/^[A-Za-z0-9._ -]+$/.test(filename)) {
    return filename;
  }

  const extension = filename.match(/\.[A-Za-z0-9]{1,16}$/)?.[0] ?? "";
  return `redacted-output${extension}`;
};

export const contentDispositionAttachment = (filename: string): string =>
  `attachment; filename="${fallbackDownloadFilename(filename)}"; filename*=UTF-8''${rfc5987Encode(filename)}`;

export const createRedactionRoutes = (
  config: ApiConfig,
  database: Database,
  storage: ObjectStorage
) => ({
  create: async (c: Context) => {
    const requestId = makeId("req");
    const auth = await authenticateApiKey(database, c.req.header("Authorization"));
    if (!auth) {
      return authProblem(c, requestId);
    }

    const idempotencyKey = normalizeIdempotencyKey(c.req.header("Idempotency-Key"));
    if (!idempotencyKey || !validateIdempotencyKey(idempotencyKey)) {
      return idempotencyKeyProblem(c, requestId);
    }

    const contentLength = Number.parseInt(c.req.header("Content-Length") ?? "", 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
      return requestTooLarge(c, requestId);
    }

    const input = await parseCreateInput(c, requestId);
    if (!input.ok) {
      return input.response;
    }

    const requestFingerprint = fingerprintCreateInput(input.value);

    const existing = await findIdempotentCreate(database, auth, idempotencyKey);
    if (existing.kind === "found") {
      if (existing.requestFingerprint !== requestFingerprint) {
        return idempotencyConflictProblem(c, requestId);
      }

      return c.json(serializeCreateResponse(existing.job), 202);
    }

    const jobId = makeId("redact_job");
    const inputObjectKey = `redactions/${auth.tenantId}/${jobId}/input`;

    await storage.putObject(
      inputObjectKey,
      input.value.inputBytes,
      input.value.contentType
    );

    const jobValues = {
      jobId,
      requestId,
      accountId: auth.accountId,
      tenantId: auth.tenantId,
      apiKeyId: auth.apiKeyId,
      status: "queued" as const,
      inputSource: input.value.inputSource,
      inputTypeHint: input.value.inputTypeHint,
      inputType: input.value.inputType,
      inputObjectKey,
      inputFilename: input.value.inputFilename,
      inputSizeBytes: input.value.inputBytes.byteLength,
      effectivePolicyJson: input.value.effectivePolicy,
      requestMetadataJson: input.value.requestMetadata,
      redactionStyle: "mask",
      detectedCategories: [],
      warningsJson: []
    };

    try {
      await database.db.transaction(async (tx) => {
        await tx.insert(redactionJobs).values(jobValues);
        await tx.insert(redactionCreateIdempotency).values(
          createIdempotencyRecord({
            auth,
            idempotencyKey,
            requestFingerprint,
            jobId
          })
        );
      });
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      const raced = await findIdempotentCreate(database, auth, idempotencyKey);
      if (raced.kind === "found") {
        if (raced.requestFingerprint !== requestFingerprint) {
          return idempotencyConflictProblem(c, requestId);
        }

        return c.json(serializeCreateResponse(raced.job), 202);
      }

      throw error;
    }

    return c.json(serializeCreateResponse(jobValues), 202);
  },
  get: async (c: Context) => {
    const requestId = makeId("req");
    const auth = await authenticateApiKey(database, c.req.header("Authorization"));
    if (!auth) {
      return authProblem(c, requestId);
    }

    const jobId = c.req.param("job_id") ?? "";
    const job = await findJobForApiKey(database, auth, jobId);
    if (!job) {
      return problemResponse(
        c,
        problem(
          requestId,
          404,
          "NOT_FOUND",
          "Not found",
          "Redact job 不存在。"
        ),
        404
      );
    }

    if (isTerminalRedactionStatus(job.status) && !job.settledAt) {
      await settleRedactionJobs(database, [job.jobId]);
    }
    return c.json(serializeJob(config, job));
  },
  download: async (c: Context) => {
    const requestId = makeId("req");
    const jobId = c.req.param("job_id") ?? "";
    const token = c.req.query("token");

    let job;
    if (token) {
      const candidate = await findJobById(database, jobId);
      if (
        !candidate ||
        !verifyDownloadToken(
          config.downloadTokenSecret,
          candidate.jobId,
          candidate.outputExpiresAt,
          token
        )
      ) {
        return authProblem(c, requestId);
      }
      job = candidate;
    } else {
      const auth = await authenticateApiKey(database, c.req.header("Authorization"));
      if (!auth) {
        return authProblem(c, requestId);
      }

      job = await findJobForApiKey(database, auth, jobId);
      if (!job) {
        return problemResponse(
          c,
          problem(
            requestId,
            404,
            "NOT_FOUND",
            "Not found",
            "Redact job 不存在。"
          ),
          404
        );
      }
    }

    if (job.status === "expired") {
      return problemResponse(
        c,
        problem(
          requestId,
          410,
          "OUTPUT_EXPIRED",
          "Output expired",
          "脱敏后文件已过期。"
        ),
        410
      );
    }

    if (job.status !== "completed" || !job.outputObjectKey) {
      return problemResponse(
        c,
        problem(
          requestId,
          409,
          "JOB_NOT_READY",
          "Job not ready",
          "Redact job 未完成。",
          true
        ),
        409
      );
    }

    if (job.outputExpiresAt && job.outputExpiresAt.getTime() < Date.now()) {
      return problemResponse(
        c,
        problem(
          requestId,
          410,
          "OUTPUT_EXPIRED",
          "Output expired",
          "脱敏后文件已过期。"
        ),
        410
      );
    }

    if (!job.settledAt) {
      await settleRedactionJobs(database, [job.jobId]);
    }

    const output = await storage.getObject(job.outputObjectKey);
    const contentType = job.outputMimeType ?? output.contentType;
    const filename = job.outputFilename ?? `${job.jobId}.redacted.txt`;

    return c.body(new Uint8Array(output.bytes), 200 as ContentfulStatusCode, {
      "Content-Type": contentType,
      "Content-Disposition": contentDispositionAttachment(filename)
    });
  }
});

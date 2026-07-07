import type { ApiConfig } from "../config.js";
import type { RedactionJobRow } from "../db/schema.js";
import { buildDownloadUrl } from "./download-token.js";
import { serializePolicySummary } from "./policy.js";

export const RETRY_AFTER_SECONDS = 2;

export const serializeCreateResponse = (
  job: Pick<RedactionJobRow, "jobId" | "requestId" | "effectivePolicyJson">
) => ({
  job_id: job.jobId,
  request_id: job.requestId,
  status: "queued" as const,
  retry_after_seconds: RETRY_AFTER_SECONDS,
  policy: serializePolicySummary(job.effectivePolicyJson)
});

export const serializeJob = (config: ApiConfig, job: RedactionJobRow) => {
  const base = {
    job_id: job.jobId,
    request_id: job.requestId,
    status: job.status,
    policy: serializePolicySummary(job.effectivePolicyJson),
    created_at: job.createdAt.toISOString()
  };

  if (job.status === "queued") {
    return {
      ...base,
      retry_after_seconds: RETRY_AFTER_SECONDS
    };
  }

  if (job.status === "processing") {
    return {
      ...base,
      input_type: job.inputType,
      redaction_style: job.redactionStyle,
      retry_after_seconds: RETRY_AFTER_SECONDS
    };
  }

  if (job.status === "completed") {
    return {
      ...base,
      input_type: job.inputType,
      redaction_style: job.redactionStyle,
      detected_categories: job.detectedCategories,
      redaction_count: job.redactionCount ?? 0,
      warnings: job.warningsJson,
      output_file: {
        filename: job.outputFilename,
        mime_type: job.outputMimeType,
        size_bytes: job.outputSizeBytes,
        expires_at: job.outputExpiresAt?.toISOString(),
        download_url: buildDownloadUrl(config, job.jobId, job.outputExpiresAt)
      }
    };
  }

  if (job.status === "failed" || job.status === "unsupported") {
    return {
      ...base,
      error: job.errorJson
    };
  }

  return base;
};

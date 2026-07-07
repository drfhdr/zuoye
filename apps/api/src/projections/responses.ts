import type { Context } from "hono";

import type { ApiConfig } from "../config.js";
import type {
  accounts,
  apiKeys,
  creditLedgerEntries,
  redactionJobs,
  usageRecords
} from "../db/schema.js";
import { DAY_MS, utcDateString, type UsageSummaryRange } from "../query/date-range.js";
import { buildDownloadUrl } from "../redactions/download-token.js";

type AccountRow = typeof accounts.$inferSelect;
type ApiKeyRow = typeof apiKeys.$inferSelect;
type RedactionJobRow = typeof redactionJobs.$inferSelect;
type UsageRecordRow = typeof usageRecords.$inferSelect;
type CreditLedgerEntryRow = typeof creditLedgerEntries.$inferSelect;

export const parseLimit = (c: Context): number => {
  const raw = c.req.query("limit");
  const parsed = raw ? Number.parseInt(raw, 10) : 50;
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 50;
  }
  return Math.min(parsed, 100);
};

export const parseUsageSummaryDays = (c: Context): 7 | 30 => {
  return c.req.query("days") === "7" ? 7 : 30;
};

export type UsageSummaryAggregateRow = {
  date: string;
  jobs: number;
  // postgres.js 对 sum()::bigint 返回 string，mapper 统一 Number() 收敛。
  input_bytes: number | string;
};

export const mapConsoleUsageSummary = (
  rows: UsageSummaryAggregateRow[],
  range: UsageSummaryRange
) => {
  const byDate = new Map(
    rows.map((row) => [row.date, { jobs: row.jobs, input_bytes: Number(row.input_bytes) }])
  );
  const start = Date.parse(`${range.from}T00:00:00.000Z`);

  const series = Array.from({ length: range.days }, (_, index) => {
    const date = utcDateString(new Date(start + index * DAY_MS));
    const bucket = byDate.get(date);
    return {
      date,
      jobs: bucket?.jobs ?? 0,
      input_bytes: bucket?.input_bytes ?? 0
    };
  });

  return {
    range,
    days: series,
    totals: {
      jobs: series.reduce((sum, day) => sum + day.jobs, 0),
      input_bytes: series.reduce((sum, day) => sum + day.input_bytes, 0)
    }
  };
};

export const listEnvelope = <T>(items: T[], nextCursor: string | null = null) => ({
  items,
  next_cursor: nextCursor
});

export const mapConsoleApiKey = (
  apiKey: ApiKeyRow,
  options: { includeAccount?: boolean } = {}
) => ({
  api_key_id: apiKey.apiKeyId,
  name: apiKey.name,
  key_prefix: apiKey.keyPrefix,
  status: apiKey.status,
  created_at: apiKey.createdAt,
  last_used_at: apiKey.lastUsedAt,
  ...(options.includeAccount ? { account_id: apiKey.accountId } : {})
});

export const mapConsoleRedactionJobSummary = (
  config: ApiConfig,
  job: RedactionJobRow,
  options: { includeAccount?: boolean; includeApiKey?: boolean } = {}
) => ({
  job_id: job.jobId,
  request_id: job.requestId,
  status: job.status,
  input_source: job.inputSource,
  input_type: job.inputType,
  input_filename: job.inputFilename,
  input_size_bytes: job.inputSizeBytes,
  redaction_count: job.redactionCount,
  detected_categories: job.detectedCategories,
  created_at: job.createdAt,
  completed_at: job.completedAt,
  output_file:
    job.status === "completed" && job.outputFilename
      ? {
          filename: job.outputFilename,
          mime_type: job.outputMimeType,
          size_bytes: job.outputSizeBytes,
          expires_at: job.outputExpiresAt,
          download_url: buildDownloadUrl(config, job.jobId, job.outputExpiresAt)
        }
      : null,
  ...(options.includeAccount ? { account_id: job.accountId } : {}),
  ...(options.includeApiKey ? { api_key_id: job.apiKeyId } : {})
});

export const mapConsoleRedactionJobDetail = (
  config: ApiConfig,
  job: RedactionJobRow,
  options: { includeAccount?: boolean; includeApiKey?: boolean } = {}
) => ({
  ...mapConsoleRedactionJobSummary(config, job, options),
  warnings: job.warningsJson,
  error: job.errorJson,
  redaction_style: job.redactionStyle
});

export const mapConsoleUsageRecord = (
  usage: UsageRecordRow,
  options: { includeAccount?: boolean; includeApiKey?: boolean } = {}
) => ({
  usage_record_id: usage.usageRecordId,
  request_id: usage.requestId,
  job_id: usage.jobId,
  product: usage.product,
  operation: usage.operation,
  input_type: usage.inputType,
  input_bytes: usage.inputBytes,
  page_count: usage.pageCount,
  extracted_chars: usage.extractedChars,
  usage_unit_type: usage.usageUnitType,
  usage_unit_count: usage.usageUnitCount,
  status: usage.status,
  created_at: usage.createdAt,
  ...(options.includeAccount ? { account_id: usage.accountId } : {}),
  ...(options.includeApiKey ? { api_key_id: usage.apiKeyId } : {})
});

export const mapConsoleLedgerEntry = (
  entry: CreditLedgerEntryRow,
  options: { includeAccount?: boolean } = {}
) => ({
  ledger_entry_id: entry.ledgerEntryId,
  entry_type: entry.entryType,
  delta_credits: entry.deltaCredits,
  balance_after: entry.balanceAfter,
  source_type: entry.sourceType,
  source_id: entry.sourceId,
  reason: entry.reason,
  created_at: entry.createdAt,
  ...(options.includeAccount ? { account_id: entry.accountId } : {})
});

export const mapAccountSummary = (account: AccountRow) => ({
  account_id: account.accountId,
  tenant_id: account.tenantId,
  owner_user_id: account.ownerUserId,
  status: account.status,
  credit_balance: account.creditBalance,
  created_at: account.createdAt
});

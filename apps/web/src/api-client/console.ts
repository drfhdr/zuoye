import { fetchInternal, fetchInternalOrNull } from "./http";
import { buildInternalQuery, type DateRangeValue } from "../lib/date-range";
import { buildPathWithQuery } from "../lib/list-query";
import type {
  ConsoleApiKey,
  ConsoleCreditLedgerEntry,
  ConsoleOverview,
  ConsoleRedactionJobDetail,
  ConsoleRedactionJobSummary,
  ConsoleUsageRecord,
  ConsoleUsageSummary,
  DifyRedactIntegration,
  ListEnvelope,
  RedactionStatus
} from "./types";

const LIST_LIMIT = 100;

type DateRangeOptions = {
  range?: DateRangeValue;
};

type RedactionJobListOptions = {
  status?: RedactionStatus | null;
  cursor?: string | null;
  limit?: number;
};

export const getConsoleOverview = () => fetchInternal<ConsoleOverview>("/console/overview");

export const getConsoleApiKeys = () =>
  fetchInternal<ListEnvelope<ConsoleApiKey>>(`/console/api-keys?limit=${LIST_LIMIT}`);

export const getConsoleRedactionJobs = (options: RedactionJobListOptions = {}) =>
  fetchInternal<ListEnvelope<ConsoleRedactionJobSummary>>(
    buildPathWithQuery("/console/redaction-jobs", {
      limit: options.limit ?? LIST_LIMIT,
      status: options.status,
      cursor: options.cursor
    })
  );

export const getConsoleRedactionJob = (jobId: string) =>
  fetchInternalOrNull<ConsoleRedactionJobDetail>(
    `/console/redaction-jobs/${encodeURIComponent(jobId)}`
  );

export const getConsoleUsage = (options: DateRangeOptions = {}) =>
  fetchInternal<ListEnvelope<ConsoleUsageRecord>>(
    `/console/usage?${buildInternalQuery({ limit: LIST_LIMIT }, options.range)}`
  );

export const getConsoleUsageSummary = ({
  days = 30,
  range
}: DateRangeOptions & { days?: 7 | 30 } = {}) =>
  fetchInternal<ConsoleUsageSummary>(
    `/console/usage/summary?${buildInternalQuery(
      { days: range?.since && range?.until ? undefined : days },
      range
    )}`
  );

export const getConsoleLedger = (options: DateRangeOptions = {}) =>
  fetchInternal<ListEnvelope<ConsoleCreditLedgerEntry>>(
    `/console/ledger?${buildInternalQuery({ limit: LIST_LIMIT }, options.range)}`
  );

export const getConsoleDifyRedactIntegration = () =>
  fetchInternal<DifyRedactIntegration>("/console/integrations/dify-redact");

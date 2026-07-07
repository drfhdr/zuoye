import { fetchInternal, fetchInternalOrNull } from "./http";
import { buildInternalQuery, type DateRangeValue } from "../lib/date-range";
import { buildPathWithQuery } from "../lib/list-query";
import type {
  AdminAccountDetail,
  AdminAccountSummary,
  AdminApiKey,
  AdminLedgerEntry,
  AdminOverview,
  AdminRedactionJob,
  AdminRedactionJobDetail,
  AdminUsageRecord,
  ConsoleUsageSummary,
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

export const getAdminOverview = () => fetchInternal<AdminOverview>("/admin/overview", "admin");

export const getAdminAccounts = () =>
  fetchInternal<ListEnvelope<AdminAccountSummary>>(`/admin/accounts?limit=${LIST_LIMIT}`, "admin");

export const getAdminAccount = (accountId: string) =>
  fetchInternalOrNull<AdminAccountDetail>(
    `/admin/accounts/${encodeURIComponent(accountId)}`,
    "admin"
  );

export const getAdminApiKeys = () =>
  fetchInternal<ListEnvelope<AdminApiKey>>(`/admin/api-keys?limit=${LIST_LIMIT}`, "admin");

export const getAdminRedactionJobs = (options: RedactionJobListOptions = {}) =>
  fetchInternal<ListEnvelope<AdminRedactionJob>>(
    buildPathWithQuery("/admin/redaction-jobs", {
      limit: options.limit ?? LIST_LIMIT,
      status: options.status,
      cursor: options.cursor
    }),
    "admin"
  );

export const getAdminRedactionJob = (jobId: string) =>
  fetchInternalOrNull<AdminRedactionJobDetail>(
    `/admin/redaction-jobs/${encodeURIComponent(jobId)}`,
    "admin"
  );

export const getAdminUsage = (options: DateRangeOptions = {}) =>
  fetchInternal<ListEnvelope<AdminUsageRecord>>(
    `/admin/usage?${buildInternalQuery({ limit: LIST_LIMIT }, options.range)}`,
    "admin"
  );

export const getAdminUsageSummary = (days: 7 | 30 = 30) =>
  fetchInternal<ConsoleUsageSummary>(`/admin/usage/summary?days=${days}`, "admin");

export const getAdminLedger = (options: DateRangeOptions = {}) =>
  fetchInternal<ListEnvelope<AdminLedgerEntry>>(
    `/admin/ledger?${buildInternalQuery({ limit: LIST_LIMIT }, options.range)}`,
    "admin"
  );

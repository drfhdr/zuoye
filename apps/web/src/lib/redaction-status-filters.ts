import type { RedactionStatus } from "../api-client/types";
import { REDACTION_STATUS_LABELS } from "./labels";

export type RedactionStatusFilter = {
  label: string;
  value: RedactionStatus | null;
};

export const REDACTION_STATUS_FILTERS: RedactionStatusFilter[] = [
  { label: "全部", value: null },
  { label: REDACTION_STATUS_LABELS.queued.label, value: "queued" },
  { label: REDACTION_STATUS_LABELS.processing.label, value: "processing" },
  { label: REDACTION_STATUS_LABELS.completed.label, value: "completed" },
  { label: REDACTION_STATUS_LABELS.failed.label, value: "failed" },
  { label: REDACTION_STATUS_LABELS.unsupported.label, value: "unsupported" },
  { label: REDACTION_STATUS_LABELS.expired.label, value: "expired" }
];

export const parseRedactionStatusFilter = (raw: string | undefined): RedactionStatus | null =>
  REDACTION_STATUS_FILTERS.some((filter) => filter.value === raw)
    ? (raw as RedactionStatus)
    : null;

export const redactionStatusFilterHref = (
  path: string,
  status: RedactionStatus | null,
  options: { cursor?: string | null; limit?: string | null } = {}
): string => {
  const params = new URLSearchParams();
  if (status) {
    params.set("status", status);
  }
  if (options.limit) {
    params.set("limit", options.limit);
  }

  const query = params.toString();
  return query ? `${path}?${query}` : path;
};

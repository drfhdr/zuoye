import type { RedactionStatus } from "../../api-client/types";
import {
  ACCOUNT_STATUS_LABELS,
  API_KEY_STATUS_LABELS,
  LEDGER_ENTRY_TYPE_LABELS,
  REDACTION_STATUS_LABELS,
  USAGE_STATUS_LABELS
} from "../../lib/labels";
import { Badge } from "../ui/badge";

export const JobStatusBadge = ({ status }: { status: RedactionStatus }) => {
  const { label, tone } = REDACTION_STATUS_LABELS[status];
  return <Badge tone={tone}>{label}</Badge>;
};

export const ApiKeyStatusBadge = ({ status }: { status: string }) => {
  const entry = API_KEY_STATUS_LABELS[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
};

export const AccountStatusBadge = ({ status }: { status: string }) => {
  const entry = ACCOUNT_STATUS_LABELS[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
};

export const LedgerEntryTypeBadge = ({ entryType }: { entryType: string }) => {
  const entry = LEDGER_ENTRY_TYPE_LABELS[entryType] ?? {
    label: entryType,
    tone: "neutral" as const
  };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
};

export const UsageStatusBadge = ({ status }: { status: string }) => {
  const entry = USAGE_STATUS_LABELS[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
};

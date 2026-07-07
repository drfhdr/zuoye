// 手写镜像 packages/contracts/openapi.internal.yaml；字段以 contract 为事实源，改契约后逐字段核对。
// 日期经 API JSON 序列化后全部是 ISO 字符串。

export type RedactionStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "unsupported"
  | "expired";

export type Problem = {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  request_id: string;
  retryable: boolean;
};

export type ListEnvelope<T> = {
  items: T[];
  next_cursor: string | null;
};

export type ConsoleApiKey = {
  api_key_id: string;
  name: string;
  key_prefix: string;
  status: string;
  created_at: string;
  last_used_at: string | null;
};

export type CreateApiKeyResponse = {
  api_key: ConsoleApiKey;
  secret: string;
};

export type OutputFile = {
  filename: string;
  mime_type: string | null;
  size_bytes: number | null;
  expires_at: string | null;
  download_url: string;
};

export type ConsoleRedactionJobSummary = {
  job_id: string;
  request_id: string;
  status: RedactionStatus;
  input_source: "text" | "file";
  input_type: "text" | "markdown" | "docx" | "pdf" | "pptx" | null;
  input_filename: string | null;
  input_size_bytes: number;
  redaction_count: number | null;
  detected_categories: string[];
  created_at: string;
  completed_at: string | null;
  output_file: OutputFile | null;
};

export type RedactionWarning = {
  code: string;
  message: string;
  severity: string;
};

export type ConsoleRedactionJobDetail = ConsoleRedactionJobSummary & {
  warnings: RedactionWarning[];
  error: Problem | null;
  redaction_style: "mask";
};

export type ConsoleUsageRecord = {
  usage_record_id: string;
  request_id: string;
  job_id: string | null;
  product: "redact";
  operation: string;
  input_type: "text" | "markdown" | "docx" | "pdf" | "pptx" | null;
  input_bytes: number | null;
  page_count: number | null;
  extracted_chars: number | null;
  usage_unit_type: string | null;
  usage_unit_count: number | null;
  status: string;
  created_at: string;
};

export type ConsoleUsageSummaryDay = {
  date: string;
  jobs: number;
  input_bytes: number;
};

export type ConsoleUsageSummary = {
  range: { from: string; to: string; days: number };
  days: ConsoleUsageSummaryDay[];
  totals: { jobs: number; input_bytes: number };
};

export type ConsoleCreditLedgerEntry = {
  ledger_entry_id: string;
  entry_type: string;
  delta_credits: number;
  balance_after: number;
  source_type: string;
  source_id: string | null;
  reason: string | null;
  created_at: string;
};

export type ConsoleOverview = {
  account: { account_id: string; status: string };
  balance: { credits: number };
  api_keys: { active_count: number; last_used_at: string | null };
  redact: { recent_job_count: number; failed_job_count: number };
  recent_jobs: ConsoleRedactionJobSummary[];
  recent_ledger_entries: ConsoleCreditLedgerEntry[];
};

export type DifyRedactIntegration = {
  provider_display_name: string;
  plugin_namespace: string;
  tools: string[];
  api_base_url: string;
  api_key_help: string;
};

export type AdminAccountSummary = {
  account_id: string;
  tenant_id: string;
  owner_user_id: string;
  status: string;
  credit_balance: number;
  created_at: string;
};

export type AdminRedactionJob = ConsoleRedactionJobSummary & {
  account_id: string;
  api_key_id: string;
};

export type AdminRedactionJobDetail = ConsoleRedactionJobDetail & {
  account_id: string;
  api_key_id: string;
};

export type AdminApiKey = ConsoleApiKey & { account_id: string };

export type AdminUsageRecord = ConsoleUsageRecord & {
  account_id: string;
  api_key_id: string;
};

export type AdminLedgerEntry = ConsoleCreditLedgerEntry & { account_id: string };

export type AdminOverview = {
  accounts: { total_count: number; active_count: number };
  redact: { recent_job_count: number; failed_job_count: number };
  recent_jobs: AdminRedactionJob[];
  recent_ledger_entries: AdminLedgerEntry[];
};

export type AdminAccountDetail = {
  account: AdminAccountSummary;
  api_keys: ConsoleApiKey[];
  recent_jobs: AdminRedactionJob[];
  recent_ledger_entries: AdminLedgerEntry[];
};

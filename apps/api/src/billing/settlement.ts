import type { createDatabase } from "../db/client.js";
import type { Problem, RedactionStatus } from "../db/schema.js";
import { makeId } from "../ids.js";
import { validateUsageSettlementInput } from "../contracts/internal-schemas.js";

type Database = ReturnType<typeof createDatabase>;

const TERMINAL_REDACTION_STATUSES: RedactionStatus[] = [
  "completed",
  "failed",
  "unsupported",
  "expired"
];

const SETTLE_BATCH_LIMIT = 100;

type SettledJobRow = {
  job_id: string;
  request_id: string;
  account_id: string;
  tenant_id: string;
  api_key_id: string;
  status: RedactionStatus;
  input_type: string | null;
  input_size_bytes: number;
  detected_categories: string[];
  redaction_count: number | null;
  error_json: Problem | null;
  created_at: Date | string;
  completed_at: Date | string | null;
};

// drizzle 的 postgres-js 适配器把底层 client 的 timestamp 解析改为返回原始字符串。
const toIsoString = (value: Date | string): string =>
  (value instanceof Date ? value : new Date(value)).toISOString();

type RedactionChargeDecision =
  | { kind: "not_chargeable_status"; status: RedactionStatus }
  | { kind: "no_charge_configured" };

export const isTerminalRedactionStatus = (status: RedactionStatus): boolean =>
  TERMINAL_REDACTION_STATUSES.includes(status);

const buildSettlementInput = (row: SettledJobRow) => ({
  job_id: row.job_id,
  request_id: row.request_id,
  account_id: row.account_id,
  tenant_id: row.tenant_id,
  api_key_id: row.api_key_id,
  product: "redact",
  operation: "redaction",
  input_type: row.input_type,
  input_bytes: row.input_size_bytes,
  page_count: null,
  extracted_chars: null,
  detected_categories: row.detected_categories,
  redaction_count: row.redaction_count,
  status: row.status,
  error_code: row.error_json?.code ?? null,
  created_at: toIsoString(row.created_at),
  completed_at: row.completed_at === null ? null : toIsoString(row.completed_at)
});

const decideRedactionCharge = (status: RedactionStatus): RedactionChargeDecision => {
  if (status !== "completed") {
    return { kind: "not_chargeable_status", status };
  }

  return { kind: "no_charge_configured" };
};

const settleRedactionCharge = (
  _row: SettledJobRow,
  decision: RedactionChargeDecision
): void => {
  switch (decision.kind) {
    case "not_chargeable_status":
    case "no_charge_configured":
      return;
  }
};

export const settleRedactionJobs = async (
  database: Database,
  jobIds?: string[]
): Promise<number> => {
  const sql = database.client;
  let settledCount = 0;

  await sql.begin(async (tx) => {
    const rows = (await tx`
      WITH candidates AS (
        SELECT job_id
        FROM app.redaction_job
        WHERE status IN ${tx(TERMINAL_REDACTION_STATUSES)}
          AND settled_at IS NULL
          ${jobIds ? tx`AND job_id IN ${tx(jobIds)}` : tx``}
        ORDER BY completed_at NULLS FIRST
        LIMIT ${SETTLE_BATCH_LIMIT}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE app.redaction_job job
      SET settled_at = now()
      FROM candidates
      WHERE job.job_id = candidates.job_id
      RETURNING
        job.job_id,
        job.request_id,
        job.account_id,
        job.tenant_id,
        job.api_key_id,
        job.status,
        job.input_type,
        job.input_size_bytes,
        job.detected_categories,
        job.redaction_count,
        job.error_json,
        job.created_at,
        job.completed_at
    `) as unknown as SettledJobRow[];

    for (const row of rows) {
      validateUsageSettlementInput(buildSettlementInput(row));

      await tx`
        INSERT INTO app.usage_record (
          usage_record_id,
          request_id,
          job_id,
          account_id,
          tenant_id,
          api_key_id,
          product,
          operation,
          input_type,
          input_bytes,
          page_count,
          extracted_chars,
          usage_unit_type,
          usage_unit_count,
          status
        )
        VALUES (
          ${makeId("usage")},
          ${row.request_id},
          ${row.job_id},
          ${row.account_id},
          ${row.tenant_id},
          ${row.api_key_id},
          'redact',
          'redaction',
          ${row.input_type},
          ${row.input_size_bytes},
          ${null},
          ${null},
          ${null},
          ${null},
          ${row.status}
        )
        ON CONFLICT (product, operation, job_id) DO NOTHING
      `;

      settleRedactionCharge(row, decideRedactionCharge(row.status));
    }

    settledCount = rows.length;
  });

  return settledCount;
};

import { settleRedactionJobs } from "../billing/settlement.js";
import type { ApiConfig } from "../config.js";
import type { createDatabase } from "../db/client.js";

type Database = ReturnType<typeof createDatabase>;

export const MAX_REDACTION_ATTEMPTS = 3;

// 顺序固定：先结算后过期，保证 completed job 以 completed 状态入账。
export const runMaintenanceOnce = async (database: Database): Promise<void> => {
  const sql = database.client;

  await settleRedactionJobs(database);

  await sql`
    UPDATE app.redaction_job
    SET status = 'expired',
        updated_at = now()
    WHERE status = 'completed'
      AND output_expires_at IS NOT NULL
      AND output_expires_at < now()
  `;

  await sql`
    UPDATE app.redaction_job
    SET status = 'failed',
        error_json = jsonb_build_object(
          'type', 'https://docs.modeio.com/errors/redaction-failed',
          'title', 'Redaction failed',
          'status', 500,
          'detail', '任务多次处理未完成，已停止重试。',
          'code', 'REDACTION_FAILED',
          'request_id', request_id,
          'retryable', false
        ),
        completed_at = now(),
        updated_at = now()
    WHERE status = 'processing'
      AND lock_expires_at < now()
      AND attempt_count >= ${MAX_REDACTION_ATTEMPTS}
  `;

  await sql`
    DELETE FROM app.redaction_create_idempotency
    WHERE expires_at < now()
  `;
};

export const startMaintenanceLoop = (
  config: ApiConfig,
  database: Database
): (() => void) => {
  let running = false;

  const tick = async () => {
    if (running) {
      return;
    }
    running = true;
    try {
      await runMaintenanceOnce(database);
    } catch (error) {
      console.error("Maintenance loop failed:", error);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, config.maintenanceIntervalSeconds * 1000);
  timer.unref();
  void tick();

  return () => clearInterval(timer);
};

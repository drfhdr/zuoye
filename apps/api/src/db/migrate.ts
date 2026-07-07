import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { createLedgerEntry } from "../billing/ledger.js";
import { loadConfig } from "../config.js";
import * as schema from "./schema.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const hashApiKey = (apiKey: string): string =>
  createHash("sha256").update(apiKey, "utf8").digest("hex");

const main = async () => {
  const config = loadConfig();
  const sql = postgres(config.databaseUrl, {
    max: 1,
    onnotice: () => undefined,
    prepare: false
  });

  try {
    const migrationPath = join(__dirname, "migrations", "0001_initial.sql");
    const migrationSql = await readFile(migrationPath, "utf8");
    await sql.unsafe(migrationSql);

    const devApiKey =
      process.env.MODEIO_DEV_API_KEY ??
      "mk_test_localdev_devsecret000000000000000000000000";
    const devApiKeyHash = hashApiKey(devApiKey);
    const devApiKeyPrefix = devApiKey.split("_").slice(0, 3).join("_");

    await sql`
      INSERT INTO app.auth_user (
        id,
        name,
        email,
        email_verified,
        staff
      )
      VALUES (
        'usr_dev',
        'Local Dev',
        'dev@modeio.local',
        true,
        false
      )
      ON CONFLICT (id) DO NOTHING
    `;

    await sql`
      INSERT INTO app.tenant (tenant_id, status)
      VALUES ('tnt_dev', 'active')
      ON CONFLICT (tenant_id) DO NOTHING
    `;

    await sql`
      INSERT INTO app.account (account_id, tenant_id, owner_user_id, credit_balance, status)
      VALUES ('acct_dev', 'tnt_dev', 'usr_dev', 0, 'active')
      ON CONFLICT (account_id) DO NOTHING
    `;

    // 开发初始额度走账本入账：余额变化必须有 CreditLedgerEntry 对应条目。
    await createLedgerEntry(drizzle(sql, { schema }), {
      accountId: "acct_dev",
      tenantId: "tnt_dev",
      entryType: "manual_grant",
      deltaCredits: 100_000,
      sourceType: "manual_grant",
      sourceId: "dev-bootstrap",
      idempotencyKey: "manual_grant:dev-bootstrap",
      reason: "本地开发初始额度"
    });

    await sql`
      INSERT INTO app.api_key (
        api_key_id,
        account_id,
        tenant_id,
        name,
        key_prefix,
        key_hash,
        status
      )
      VALUES (
        'key_dev',
        'acct_dev',
        'tnt_dev',
        'Local smoke key',
        ${devApiKeyPrefix},
        ${devApiKeyHash},
        'active'
      )
      ON CONFLICT (api_key_id) DO UPDATE
      SET key_prefix = EXCLUDED.key_prefix,
          key_hash = EXCLUDED.key_hash,
          status = 'active'
    `;

    console.log("Database migration complete.");
  } finally {
    await sql.end();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

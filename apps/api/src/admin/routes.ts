import { and, desc, eq, type SQL } from "drizzle-orm";
import type { Context } from "hono";

import type { SessionGuard } from "../auth/session-guard.js";
import type { ApiConfig } from "../config.js";
import {
  listEnvelope,
  mapAccountSummary,
  mapConsoleApiKey,
  mapConsoleLedgerEntry,
  mapConsoleRedactionJobDetail,
  mapConsoleRedactionJobSummary,
  mapConsoleUsageRecord,
  mapConsoleUsageSummary,
  parseLimit,
  parseUsageSummaryDays
} from "../projections/responses.js";
import { usageSummaryRangeFromDays } from "../query/date-range.js";
import { invalidDateRangeResponse, parseDateRangeRequest } from "../query/date-range-response.js";
import { createdAtDateRangeConditions } from "../query/date-range-sql.js";
import { selectUsageSummaryRows } from "../usage/summary.js";
import type { createDatabase } from "../db/client.js";
import {
  accounts,
  apiKeys,
  creditLedgerEntries,
  redactionJobs,
  usageRecords,
  type RedactionStatus
} from "../db/schema.js";
import { makeId } from "../ids.js";
import { problem, problemResponse } from "../problem.js";
import {
  paginateRedactionJobRows,
  parseRedactionJobCursor,
  redactionJobPageSelection,
  redactionJobCursorCondition
} from "../query/redaction-job-pagination.js";

type Database = ReturnType<typeof createDatabase>;


const isRedactionStatus = (value: string): value is RedactionStatus =>
  ["queued", "processing", "completed", "failed", "unsupported", "expired"].includes(
    value
  );

export const createAdminRoutes = (
  config: ApiConfig,
  database: Database,
  sessionGuard: SessionGuard
) => ({
  overview: async (c: Context) => {
    const requestId = makeId("req");
    const admin = await sessionGuard.requireAdminSession(c, requestId);
    if (admin instanceof Response) {
      return admin;
    }

    const accountRows = await database.db.select().from(accounts).limit(100);
    const recentJobs = await database.db
      .select()
      .from(redactionJobs)
      .orderBy(desc(redactionJobs.createdAt))
      .limit(10);
    const recentLedgerEntries = await database.db
      .select()
      .from(creditLedgerEntries)
      .orderBy(desc(creditLedgerEntries.createdAt))
      .limit(10);

    return c.json({
      accounts: {
        total_count: accountRows.length,
        active_count: accountRows.filter((account) => account.status === "active").length
      },
      redact: {
        recent_job_count: recentJobs.length,
        failed_job_count: recentJobs.filter((job) => job.status === "failed").length
      },
      recent_jobs: recentJobs.map((job) =>
        mapConsoleRedactionJobSummary(config, job, {
          includeAccount: true,
          includeApiKey: true
        })
      ),
      recent_ledger_entries: recentLedgerEntries.map((entry) =>
        mapConsoleLedgerEntry(entry, { includeAccount: true })
      )
    });
  },

  listAccounts: async (c: Context) => {
    const requestId = makeId("req");
    const admin = await sessionGuard.requireAdminSession(c, requestId);
    if (admin instanceof Response) {
      return admin;
    }

    const conditions: SQL[] = [];
    const status = c.req.query("status");
    if (status) {
      conditions.push(eq(accounts.status, status));
    }

    const rows = await database.db
      .select()
      .from(accounts)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(accounts.createdAt))
      .limit(parseLimit(c));

    return c.json(listEnvelope(rows.map(mapAccountSummary)));
  },

  getAccount: async (c: Context) => {
    const requestId = makeId("req");
    const admin = await sessionGuard.requireAdminSession(c, requestId);
    if (admin instanceof Response) {
      return admin;
    }

    const accountId = c.req.param("account_id") ?? "";
    const [account] = await database.db
      .select()
      .from(accounts)
      .where(eq(accounts.accountId, accountId))
      .limit(1);

    if (!account) {
      return problemResponse(
        c,
        problem(requestId, 404, "NOT_FOUND", "Not found", "Account 不存在。"),
        404
      );
    }

    const keys = await database.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.accountId, account.accountId))
      .orderBy(desc(apiKeys.createdAt))
      .limit(10);
    const recentJobs = await database.db
      .select()
      .from(redactionJobs)
      .where(eq(redactionJobs.accountId, account.accountId))
      .orderBy(desc(redactionJobs.createdAt))
      .limit(10);
    const recentLedgerEntries = await database.db
      .select()
      .from(creditLedgerEntries)
      .where(eq(creditLedgerEntries.accountId, account.accountId))
      .orderBy(desc(creditLedgerEntries.createdAt))
      .limit(10);

    return c.json({
      account: mapAccountSummary(account),
      api_keys: keys.map((key) => mapConsoleApiKey(key)),
      recent_jobs: recentJobs.map((job) =>
        mapConsoleRedactionJobSummary(config, job, {
          includeAccount: true,
          includeApiKey: true
        })
      ),
      recent_ledger_entries: recentLedgerEntries.map((entry) =>
        mapConsoleLedgerEntry(entry, { includeAccount: true })
      )
    });
  },

  listApiKeys: async (c: Context) => {
    const requestId = makeId("req");
    const admin = await sessionGuard.requireAdminSession(c, requestId);
    if (admin instanceof Response) {
      return admin;
    }

    const conditions: SQL[] = [];
    const accountId = c.req.query("account_id");
    const status = c.req.query("status");
    if (accountId) {
      conditions.push(eq(apiKeys.accountId, accountId));
    }
    if (status) {
      conditions.push(eq(apiKeys.status, status));
    }

    const rows = await database.db
      .select()
      .from(apiKeys)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(apiKeys.createdAt))
      .limit(parseLimit(c));

    return c.json(
      listEnvelope(rows.map((key) => mapConsoleApiKey(key, { includeAccount: true })))
    );
  },

  listRedactionJobs: async (c: Context) => {
    const requestId = makeId("req");
    const admin = await sessionGuard.requireAdminSession(c, requestId);
    if (admin instanceof Response) {
      return admin;
    }

    const conditions: SQL[] = [];
    const cursor = parseRedactionJobCursor(c.req.query("cursor"));
    if (!cursor.ok) {
      return problemResponse(
        c,
        problem(requestId, 400, "INVALID_CURSOR", "Invalid cursor", cursor.detail),
        400
      );
    }

    const accountId = c.req.query("account_id");
    const apiKeyId = c.req.query("api_key_id");
    const status = c.req.query("status");
    if (accountId) {
      conditions.push(eq(redactionJobs.accountId, accountId));
    }
    if (apiKeyId) {
      conditions.push(eq(redactionJobs.apiKeyId, apiKeyId));
    }
    if (status && isRedactionStatus(status)) {
      conditions.push(eq(redactionJobs.status, status));
    }
    const cursorCondition = redactionJobCursorCondition(cursor.cursor);
    if (cursorCondition) {
      conditions.push(cursorCondition);
    }

    const limit = parseLimit(c);
    const rows = await database.db
      .select(redactionJobPageSelection)
      .from(redactionJobs)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(redactionJobs.createdAt), desc(redactionJobs.jobId))
      .limit(limit + 1);
    const page = paginateRedactionJobRows(rows, limit);

    return c.json(
      listEnvelope(
        page.items.map((job) =>
          mapConsoleRedactionJobSummary(config, job, {
            includeAccount: true,
            includeApiKey: true
          })
        ),
        page.nextCursor
      )
    );
  },

  getRedactionJob: async (c: Context) => {
    const requestId = makeId("req");
    const admin = await sessionGuard.requireAdminSession(c, requestId);
    if (admin instanceof Response) {
      return admin;
    }

    const jobId = c.req.param("job_id") ?? "";
    const [job] = await database.db
      .select()
      .from(redactionJobs)
      .where(eq(redactionJobs.jobId, jobId))
      .limit(1);

    if (!job) {
      return problemResponse(
        c,
        problem(requestId, 404, "NOT_FOUND", "Not found", "Redact job 不存在。"),
        404
      );
    }

    return c.json(
      mapConsoleRedactionJobDetail(config, job, {
        includeAccount: true,
        includeApiKey: true
      })
    );
  },

  listUsage: async (c: Context) => {
    const requestId = makeId("req");
    const admin = await sessionGuard.requireAdminSession(c, requestId);
    if (admin instanceof Response) {
      return admin;
    }

    const conditions: SQL[] = [];
    const accountId = c.req.query("account_id");
    const apiKeyId = c.req.query("api_key_id");
    const status = c.req.query("status");
    const dateRange = parseDateRangeRequest(c);
    if (!dateRange.ok) {
      return invalidDateRangeResponse(c, requestId, dateRange);
    }
    if (accountId) {
      conditions.push(eq(usageRecords.accountId, accountId));
    }
    if (apiKeyId) {
      conditions.push(eq(usageRecords.apiKeyId, apiKeyId));
    }
    if (status) {
      conditions.push(eq(usageRecords.status, status));
    }
    conditions.push(...createdAtDateRangeConditions(usageRecords.createdAt, dateRange));

    const rows = await database.db
      .select()
      .from(usageRecords)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(usageRecords.createdAt))
      .limit(parseLimit(c));

    return c.json(
      listEnvelope(
        rows.map((usage) =>
          mapConsoleUsageRecord(usage, {
            includeAccount: true,
            includeApiKey: true
          })
        )
      )
    );
  },

  usageSummary: async (c: Context) => {
    const requestId = makeId("req");
    const admin = await sessionGuard.requireAdminSession(c, requestId);
    if (admin instanceof Response) {
      return admin;
    }

    const days = parseUsageSummaryDays(c);
    const now = new Date();
    const range = usageSummaryRangeFromDays(days, now);
    const rows = await selectUsageSummaryRows(database, range);

    return c.json(mapConsoleUsageSummary(rows, range));
  },

  listLedger: async (c: Context) => {
    const requestId = makeId("req");
    const admin = await sessionGuard.requireAdminSession(c, requestId);
    if (admin instanceof Response) {
      return admin;
    }

    const conditions: SQL[] = [];
    const accountId = c.req.query("account_id");
    const dateRange = parseDateRangeRequest(c);
    if (!dateRange.ok) {
      return invalidDateRangeResponse(c, requestId, dateRange);
    }
    if (accountId) {
      conditions.push(eq(creditLedgerEntries.accountId, accountId));
    }
    conditions.push(...createdAtDateRangeConditions(creditLedgerEntries.createdAt, dateRange));

    const rows = await database.db
      .select()
      .from(creditLedgerEntries)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(creditLedgerEntries.createdAt))
      .limit(parseLimit(c));

    return c.json(
      listEnvelope(rows.map((entry) => mapConsoleLedgerEntry(entry, { includeAccount: true })))
    );
  }
});

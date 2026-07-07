import { and, desc, eq, type SQL } from "drizzle-orm";
import type { Context } from "hono";

import {
  apiKeyPrefix,
  buildApiKeySecret,
  hashApiKey
} from "../auth/api-key.js";
import type { SessionGuard } from "../auth/session-guard.js";
import type { ApiConfig } from "../config.js";
import {
  listEnvelope,
  mapConsoleApiKey,
  mapConsoleLedgerEntry,
  mapConsoleRedactionJobDetail,
  mapConsoleRedactionJobSummary,
  mapConsoleUsageRecord,
  mapConsoleUsageSummary,
  parseLimit,
  parseUsageSummaryDays
} from "../projections/responses.js";
import {
  resolveUsageSummaryRange,
  validateUsageSummaryRange
} from "../query/date-range.js";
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
import { makeId, randomUrlToken } from "../ids.js";
import { problem, problemResponse } from "../problem.js";
import {
  paginateRedactionJobRows,
  parseRedactionJobCursor,
  redactionJobPageSelection,
  redactionJobCursorCondition
} from "../query/redaction-job-pagination.js";

type Database = ReturnType<typeof createDatabase>;


const accountConditions = (accountId: string, tenantId: string): SQL[] => [
  eq(redactionJobs.accountId, accountId),
  eq(redactionJobs.tenantId, tenantId)
];

const parseJsonBody = async (c: Context): Promise<Record<string, unknown>> => {
  try {
    const body = await c.req.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

const isRedactionStatus = (value: string): value is RedactionStatus =>
  ["queued", "processing", "completed", "failed", "unsupported", "expired"].includes(
    value
  );

export const createConsoleRoutes = (
  config: ApiConfig,
  database: Database,
  sessionGuard: SessionGuard
) => ({
  overview: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }

    const account = await database.db
      .select()
      .from(accounts)
      .where(
        and(
          eq(accounts.accountId, session.accountId),
          eq(accounts.tenantId, session.tenantId)
        )
      )
      .limit(1);
    const keys = await database.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.accountId, session.accountId));
    const recentJobs = await database.db
      .select()
      .from(redactionJobs)
      .where(and(...accountConditions(session.accountId, session.tenantId)))
      .orderBy(desc(redactionJobs.createdAt))
      .limit(5);
    const recentLedgerEntries = await database.db
      .select()
      .from(creditLedgerEntries)
      .where(eq(creditLedgerEntries.accountId, session.accountId))
      .orderBy(desc(creditLedgerEntries.createdAt))
      .limit(5);

    const activeKeys = keys.filter((key) => key.status === "active");
    const failedJobs = recentJobs.filter((job) => job.status === "failed");

    return c.json({
      account: {
        account_id: session.accountId,
        status: account[0]?.status ?? "active"
      },
      balance: {
        credits: account[0]?.creditBalance ?? 0
      },
      api_keys: {
        active_count: activeKeys.length,
        last_used_at:
          keys
            .map((key) => key.lastUsedAt)
            .filter((value): value is Date => value !== null)
            .sort((a, b) => b.getTime() - a.getTime())[0] ?? null
      },
      redact: {
        recent_job_count: recentJobs.length,
        failed_job_count: failedJobs.length
      },
      recent_jobs: recentJobs.map((job) =>
        mapConsoleRedactionJobSummary(config, job)
      ),
      recent_ledger_entries: recentLedgerEntries.map((entry) =>
        mapConsoleLedgerEntry(entry)
      )
    });
  },

  listApiKeys: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }

    const rows = await database.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.accountId, session.accountId))
      .orderBy(desc(apiKeys.createdAt))
      .limit(parseLimit(c));

    return c.json(listEnvelope(rows.map((key) => mapConsoleApiKey(key))));
  },

  createApiKey: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }

    const body = await parseJsonBody(c);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return problemResponse(
        c,
        problem(
          requestId,
          400,
          "VALIDATION_FAILED",
          "Validation failed",
          "API Key name is required.",
          false,
          [
            {
              field: "name",
              code: "REQUIRED",
              message: "API Key name is required."
            }
          ]
        ),
        400
      );
    }

    const publicId = randomUrlToken(6);
    const secret = buildApiKeySecret(config.appEnv, publicId, randomUrlToken(24));
    const row = {
      apiKeyId: makeId("key"),
      accountId: session.accountId,
      tenantId: session.tenantId,
      name,
      keyPrefix: apiKeyPrefix(secret),
      keyHash: hashApiKey(secret),
      status: "active"
    };

    await database.db.insert(apiKeys).values(row);

    const [apiKey] = await database.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.apiKeyId, row.apiKeyId))
      .limit(1);

    return c.json({
      api_key: mapConsoleApiKey(apiKey),
      secret
    });
  },

  disableApiKey: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }

    const apiKeyId = c.req.param("api_key_id") ?? "";
    await database.db
      .update(apiKeys)
      .set({ status: "disabled" })
      .where(
        and(
          eq(apiKeys.apiKeyId, apiKeyId),
          eq(apiKeys.accountId, session.accountId)
        )
      );

    const [apiKey] = await database.db
      .select()
      .from(apiKeys)
      .where(
        and(
          eq(apiKeys.apiKeyId, apiKeyId),
          eq(apiKeys.accountId, session.accountId)
        )
      )
      .limit(1);

    if (!apiKey) {
      return problemResponse(
        c,
        problem(requestId, 404, "NOT_FOUND", "Not found", "API Key 不存在。"),
        404
      );
    }

    return c.json(mapConsoleApiKey(apiKey));
  },

  listRedactionJobs: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }

    const conditions = accountConditions(session.accountId, session.tenantId);
    const cursor = parseRedactionJobCursor(c.req.query("cursor"));
    if (!cursor.ok) {
      return problemResponse(
        c,
        problem(requestId, 400, "INVALID_CURSOR", "Invalid cursor", cursor.detail),
        400
      );
    }

    const status = c.req.query("status");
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
      .where(and(...conditions))
      .orderBy(desc(redactionJobs.createdAt), desc(redactionJobs.jobId))
      .limit(limit + 1);
    const page = paginateRedactionJobRows(rows, limit);

    return c.json(
      listEnvelope(
        page.items.map((job) => mapConsoleRedactionJobSummary(config, job)),
        page.nextCursor
      )
    );
  },

  getRedactionJob: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }

    const jobId = c.req.param("job_id") ?? "";
    const [job] = await database.db
      .select()
      .from(redactionJobs)
      .where(
        and(
          eq(redactionJobs.jobId, jobId),
          eq(redactionJobs.accountId, session.accountId),
          eq(redactionJobs.tenantId, session.tenantId)
        )
      )
      .limit(1);

    if (!job) {
      return problemResponse(
        c,
        problem(requestId, 404, "NOT_FOUND", "Not found", "Redact job 不存在。"),
        404
      );
    }

    return c.json(mapConsoleRedactionJobDetail(config, job));
  },

  listUsage: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }
    const dateRange = parseDateRangeRequest(c);
    if (!dateRange.ok) {
      return invalidDateRangeResponse(c, requestId, dateRange);
    }

    const conditions: SQL[] = [
      eq(usageRecords.accountId, session.accountId),
      ...createdAtDateRangeConditions(usageRecords.createdAt, dateRange)
    ];

    const rows = await database.db
      .select()
      .from(usageRecords)
      .where(and(...conditions))
      .orderBy(desc(usageRecords.createdAt))
      .limit(parseLimit(c));

    return c.json(listEnvelope(rows.map((usage) => mapConsoleUsageRecord(usage))));
  },

  usageSummary: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }

    const dateRange = parseDateRangeRequest(c);
    if (!dateRange.ok) {
      return invalidDateRangeResponse(c, requestId, dateRange);
    }

    const fallbackDays = parseUsageSummaryDays(c);
    const now = new Date();
    const range = resolveUsageSummaryRange(dateRange, fallbackDays, now);
    const oversized = validateUsageSummaryRange(range);
    if (oversized) {
      return invalidDateRangeResponse(c, requestId, oversized);
    }
    const rows = await selectUsageSummaryRows(database, range, {
      accountId: session.accountId
    });

    return c.json(mapConsoleUsageSummary(rows, range));
  },

  listLedger: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }
    const dateRange = parseDateRangeRequest(c);
    if (!dateRange.ok) {
      return invalidDateRangeResponse(c, requestId, dateRange);
    }

    const conditions: SQL[] = [
      eq(creditLedgerEntries.accountId, session.accountId),
      ...createdAtDateRangeConditions(creditLedgerEntries.createdAt, dateRange)
    ];

    const rows = await database.db
      .select()
      .from(creditLedgerEntries)
      .where(and(...conditions))
      .orderBy(desc(creditLedgerEntries.createdAt))
      .limit(parseLimit(c));

    return c.json(listEnvelope(rows.map((entry) => mapConsoleLedgerEntry(entry))));
  },

  difyRedactIntegration: async (c: Context) => {
    const requestId = makeId("req");
    const session = await sessionGuard.requireConsoleSession(c, requestId);
    if (session instanceof Response) {
      return session;
    }

    return c.json({
      provider_display_name: "ModeIO Redact",
      plugin_namespace: "modeio_redact",
      tools: ["redact_text", "redact_file"],
      api_base_url: config.apiPublicBaseUrl,
      api_key_help:
        "Create an API Key, then paste it into the ModeIO Redact provider credential in Dify."
    });
  }
});

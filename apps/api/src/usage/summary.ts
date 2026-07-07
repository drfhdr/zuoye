import { and, eq, gte, lt, sql, type SQL } from "drizzle-orm";

import type { createDatabase } from "../db/client.js";
import { usageRecords } from "../db/schema.js";
import type { UsageSummaryAggregateRow } from "../projections/responses.js";
import { dateOnlyEndExclusive, type UsageSummaryRange } from "../query/date-range.js";

type Database = ReturnType<typeof createDatabase>;

export type UsageSummaryScope = {
  accountId?: string;
};

export const usageSummaryScopeConditions = (scope: UsageSummaryScope): SQL[] =>
  scope.accountId ? [eq(usageRecords.accountId, scope.accountId)] : [];

export const selectUsageSummaryRows = async (
  database: Database,
  range: UsageSummaryRange,
  scope: UsageSummaryScope = {}
): Promise<UsageSummaryAggregateRow[]> => {
  const from = new Date(`${range.from}T00:00:00.000Z`);
  const untilExclusive = dateOnlyEndExclusive(range.to);
  const day = sql<string>`to_char(date_trunc('day', ${usageRecords.createdAt} at time zone 'utc'), 'YYYY-MM-DD')`;

  return database.db
    .select({
      date: day,
      jobs: sql<number>`count(*)::int`,
      input_bytes: sql<string>`coalesce(sum(${usageRecords.inputBytes}), 0)::bigint`
    })
    .from(usageRecords)
    .where(
      and(
        ...usageSummaryScopeConditions(scope),
        gte(usageRecords.createdAt, from),
        lt(usageRecords.createdAt, untilExclusive)
      )
    )
    .groupBy(day);
};

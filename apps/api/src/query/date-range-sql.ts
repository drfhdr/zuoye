import { gte, lt, type SQL, type SQLWrapper } from "drizzle-orm";

import type { ValidDateRange } from "./date-range.js";

export const createdAtDateRangeConditions = (
  createdAt: SQLWrapper,
  dateRange: ValidDateRange
): SQL[] => [
  ...(dateRange.since ? [gte(createdAt, dateRange.since)] : []),
  ...(dateRange.untilExclusive ? [lt(createdAt, dateRange.untilExclusive)] : [])
];

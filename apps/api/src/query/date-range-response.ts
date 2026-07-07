import type { Context } from "hono";

import { problem, problemResponse } from "../problem.js";
import { parseDateRangeQuery, type InvalidDateRange } from "./date-range.js";

export const parseDateRangeRequest = (c: Context) =>
  parseDateRangeQuery({
    since: c.req.query("since"),
    until: c.req.query("until")
  });

export const invalidDateRangeResponse = (
  c: Context,
  requestId: string,
  parsed: InvalidDateRange
) =>
  problemResponse(
    c,
    problem(
      requestId,
      400,
      "INVALID_DATE_RANGE",
      "Invalid date range",
      parsed.detail,
      false,
      [
        {
          field: parsed.field,
          code: "INVALID_DATE_RANGE",
          message: parsed.detail
        }
      ]
    ),
    400
  );

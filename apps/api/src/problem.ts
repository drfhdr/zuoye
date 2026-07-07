import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

import type { Problem } from "./db/schema.js";

export const problem = (
  requestId: string,
  status: number,
  code: string,
  title: string,
  detail: string,
  retryable = false,
  details?: Problem["details"]
): Problem => ({
  type: `https://docs.modeio.com/errors/${code.toLowerCase().replaceAll("_", "-")}`,
  title,
  status,
  detail,
  code,
  request_id: requestId,
  retryable,
  ...(details ? { details } : {})
});

export const problemResponse = (
  c: Context,
  body: Problem,
  status: ContentfulStatusCode
) =>
  c.json(body, status, {
    "Content-Type": "application/problem+json"
  });

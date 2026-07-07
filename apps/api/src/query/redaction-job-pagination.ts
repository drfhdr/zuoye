import { and, eq, getTableColumns, lt, or, sql, type SQL } from "drizzle-orm";

import { redactionJobs, type RedactionJobRow } from "../db/schema.js";

type CursorPayload = {
  created_at: string;
  job_id: string;
};

export type RedactionJobCursor = {
  createdAt: string;
  jobId: string;
};

export type RedactionJobCursorParseResult =
  | { ok: true; cursor: RedactionJobCursor | null }
  | { ok: false; detail: string };

type RedactionJobCursorRow = Pick<RedactionJobRow, "jobId"> & {
  cursorCreatedAt: string;
};

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const CURSOR_CREATED_AT =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;

export const redactionJobPageSelection = {
  ...getTableColumns(redactionJobs),
  cursorCreatedAt: sql<string>`to_char(${redactionJobs.createdAt} at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const normalizeCursorCreatedAt = (value: string): string => {
  const [head, fractionWithZ] = value.split(".");
  if (!fractionWithZ) {
    return `${head}.000000Z`;
  }

  return `${head}.${fractionWithZ.slice(0, -1).padEnd(6, "0")}Z`;
};

export const encodeRedactionJobCursor = (row: RedactionJobCursorRow): string => {
  const payload: CursorPayload = {
    created_at: normalizeCursorCreatedAt(row.cursorCreatedAt),
    job_id: row.jobId
  };

  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
};

export const parseRedactionJobCursor = (
  raw: string | undefined
): RedactionJobCursorParseResult => {
  if (raw === undefined) {
    return { ok: true, cursor: null };
  }
  if (!raw || !BASE64URL.test(raw)) {
    return { ok: false, detail: "cursor 参数无效。" };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    return { ok: false, detail: "cursor 参数无法解析。" };
  }

  if (!isRecord(payload)) {
    return { ok: false, detail: "cursor 参数格式无效。" };
  }

  const createdAt = payload.created_at;
  const jobId = payload.job_id;
  if (typeof createdAt !== "string" || typeof jobId !== "string" || !jobId) {
    return { ok: false, detail: "cursor 参数缺少 created_at 或 job_id。" };
  }

  const parsedCreatedAt = new Date(createdAt);
  if (
    !CURSOR_CREATED_AT.test(createdAt) ||
    Number.isNaN(parsedCreatedAt.getTime()) ||
    parsedCreatedAt.toISOString().slice(0, 19) !== createdAt.slice(0, 19)
  ) {
    return { ok: false, detail: "cursor.created_at 不是合法时间。" };
  }

  return { ok: true, cursor: { createdAt: normalizeCursorCreatedAt(createdAt), jobId } };
};

export const compareRedactionJobPageOrder = (
  left: RedactionJobCursorRow,
  right: RedactionJobCursorRow
): number => {
  const leftCreatedAt = normalizeCursorCreatedAt(left.cursorCreatedAt);
  const rightCreatedAt = normalizeCursorCreatedAt(right.cursorCreatedAt);
  if (leftCreatedAt !== rightCreatedAt) {
    return rightCreatedAt.localeCompare(leftCreatedAt);
  }
  return right.jobId.localeCompare(left.jobId);
};

export const isRedactionJobPastCursor = (
  row: RedactionJobCursorRow,
  cursor: RedactionJobCursor
): boolean =>
  normalizeCursorCreatedAt(row.cursorCreatedAt) < cursor.createdAt ||
  (normalizeCursorCreatedAt(row.cursorCreatedAt) === cursor.createdAt &&
    row.jobId < cursor.jobId);

export const redactionJobCursorCondition = (
  cursor: RedactionJobCursor | null
): SQL | undefined => {
  if (!cursor) {
    return undefined;
  }

  const cursorCreatedAt = sql`${cursor.createdAt}::timestamptz`;

  return or(
    lt(redactionJobs.createdAt, cursorCreatedAt),
    and(eq(redactionJobs.createdAt, cursorCreatedAt), lt(redactionJobs.jobId, cursor.jobId))
  );
};

export const paginateRedactionJobRows = <T extends RedactionJobCursorRow>(
  rows: T[],
  limit: number
) => {
  const items = rows.slice(0, limit);
  const nextCursor =
    rows.length > limit && items.length > 0
      ? encodeRedactionJobCursor(items[items.length - 1])
      : null;

  return { items, nextCursor };
};

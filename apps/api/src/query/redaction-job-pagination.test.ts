import assert from "node:assert/strict";
import { test } from "node:test";

import {
  compareRedactionJobPageOrder,
  encodeRedactionJobCursor,
  isRedactionJobPastCursor,
  paginateRedactionJobRows,
  parseRedactionJobCursor
} from "./redaction-job-pagination.js";

const row = (jobId: string, createdAt: string) => ({
  jobId,
  cursorCreatedAt: createdAt
});

test("redaction job cursor 编码后可解析", () => {
  const cursor = encodeRedactionJobCursor(row("job_2", "2026-07-06T03:04:05.000Z"));
  const parsed = parseRedactionJobCursor(cursor);

  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed, {
    ok: true,
    cursor: {
      createdAt: "2026-07-06T03:04:05.000000Z",
      jobId: "job_2"
    }
  });
});

test("redaction job cursor 拒绝非法值", () => {
  assert.deepEqual(parseRedactionJobCursor(undefined), { ok: true, cursor: null });
  assert.equal(parseRedactionJobCursor("").ok, false);
  assert.equal(parseRedactionJobCursor("not a cursor").ok, false);
  assert.equal(
    parseRedactionJobCursor(Buffer.from(JSON.stringify({ created_at: "bad", job_id: "job_1" })).toString("base64url")).ok,
    false
  );
  assert.equal(
    parseRedactionJobCursor(Buffer.from(JSON.stringify({ created_at: "2026-02-31T00:00:00.000000Z", job_id: "job_1" })).toString("base64url")).ok,
    false
  );
  assert.equal(
    parseRedactionJobCursor(Buffer.from(JSON.stringify({ created_at: "2026-07-06T00:00:00.000Z" })).toString("base64url")).ok,
    false
  );
});

test("limit + 1 查询结果生成 next_cursor", () => {
  const rows = [
    row("job_3", "2026-07-06T00:00:00.000Z"),
    row("job_2", "2026-07-05T00:00:00.000Z"),
    row("job_1", "2026-07-04T00:00:00.000Z")
  ];

  const page = paginateRedactionJobRows(rows, 2);
  assert.deepEqual(page.items.map((item) => item.jobId), ["job_3", "job_2"]);
  assert.equal(parseRedactionJobCursor(page.nextCursor ?? "").ok, true);
  assert.equal(paginateRedactionJobRows(rows.slice(0, 2), 2).nextCursor, null);
});

test("相同 created_at 时按 job_id 稳定翻页", () => {
  const rows = [
    row("job_a", "2026-07-06T00:00:00.000Z"),
    row("job_c", "2026-07-06T00:00:00.000Z"),
    row("job_b", "2026-07-06T00:00:00.000Z"),
    row("job_z", "2026-07-05T00:00:00.000Z")
  ].sort(compareRedactionJobPageOrder);

  const firstPage = paginateRedactionJobRows(rows.slice(0, 3), 2);
  const parsed = parseRedactionJobCursor(firstPage.nextCursor ?? "");
  assert.equal(parsed.ok, true);
  if (!parsed.ok || !parsed.cursor) {
    throw new Error("cursor should parse");
  }
  const cursor = parsed.cursor;

  const secondCandidates = rows.filter((item) =>
    isRedactionJobPastCursor(item, cursor)
  );
  const secondPage = paginateRedactionJobRows(secondCandidates.slice(0, 3), 2);
  const visited = [...firstPage.items, ...secondPage.items].map((item) => item.jobId);

  assert.deepEqual(visited, ["job_c", "job_b", "job_a", "job_z"]);
  assert.equal(new Set(visited).size, visited.length);
});

test("同一毫秒内不同微秒的 created_at 不会被 cursor 边界跳过", () => {
  const rows = [
    row("job_c", "2026-07-06T00:00:00.123900Z"),
    row("job_b", "2026-07-06T00:00:00.123500Z"),
    row("job_a", "2026-07-06T00:00:00.123100Z")
  ].sort(compareRedactionJobPageOrder);

  const firstPage = paginateRedactionJobRows(rows.slice(0, 2), 1);
  const parsed = parseRedactionJobCursor(firstPage.nextCursor ?? "");
  assert.equal(parsed.ok, true);
  if (!parsed.ok || !parsed.cursor) {
    throw new Error("cursor should parse");
  }
  const cursor = parsed.cursor;

  const secondCandidates = rows.filter((item) =>
    isRedactionJobPastCursor(item, cursor)
  );

  assert.deepEqual(secondCandidates.map((item) => item.jobId), ["job_b", "job_a"]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Context } from "hono";

import {
  listEnvelope,
  mapConsoleUsageSummary,
  parseLimit,
  parseUsageSummaryDays
} from "./responses.js";

const contextWithQuery = (query: Record<string, string | undefined>): Context =>
  ({
    req: {
      query: (name: string) => query[name]
    }
  }) as unknown as Context;

const contextWithLimit = (limit: string | undefined): Context =>
  contextWithQuery({ limit });

const contextWithDays = (days: string | undefined): Context =>
  contextWithQuery({ days });

test("parseLimit 默认 50，钳制到 100", () => {
  assert.equal(parseLimit(contextWithLimit(undefined)), 50);
  assert.equal(parseLimit(contextWithLimit("20")), 20);
  assert.equal(parseLimit(contextWithLimit("500")), 100);
  assert.equal(parseLimit(contextWithLimit("0")), 50);
  assert.equal(parseLimit(contextWithLimit("abc")), 50);
});

test("listEnvelope 默认返回 null next_cursor，也可传入下一页 cursor", () => {
  assert.deepEqual(listEnvelope([1, 2]), { items: [1, 2], next_cursor: null });
  assert.deepEqual(listEnvelope([1], "cursor_1"), { items: [1], next_cursor: "cursor_1" });
});

test("parseUsageSummaryDays 只认字面 7，其余回落 30", () => {
  assert.equal(parseUsageSummaryDays(contextWithDays("7")), 7);
  assert.equal(parseUsageSummaryDays(contextWithDays(undefined)), 30);
  assert.equal(parseUsageSummaryDays(contextWithDays("14")), 30);
  assert.equal(parseUsageSummaryDays(contextWithDays("abc")), 30);
});

test("mapConsoleUsageSummary 补零成连续日期轴并汇总", () => {
  const summary = mapConsoleUsageSummary(
    [
      { date: "2026-07-01", jobs: 3, input_bytes: "156226" },
      { date: "2026-06-27", jobs: 2, input_bytes: 4096 }
    ],
    { from: "2026-06-26", to: "2026-07-02", days: 7 }
  );

  assert.equal(summary.days.length, 7);
  assert.deepEqual(summary.range, { from: "2026-06-26", to: "2026-07-02", days: 7 });
  assert.deepEqual(summary.days[0], { date: "2026-06-26", jobs: 0, input_bytes: 0 });
  assert.deepEqual(summary.days[5], { date: "2026-07-01", jobs: 3, input_bytes: 156226 });
  assert.deepEqual(summary.totals, { jobs: 5, input_bytes: 160322 });
});

test("mapConsoleUsageSummary 空数据返回全零轴", () => {
  const summary = mapConsoleUsageSummary([], {
    from: "2026-06-03",
    to: "2026-07-02",
    days: 30
  });
  assert.equal(summary.days.length, 30);
  assert.equal(summary.range.from, "2026-06-03");
  assert.equal(summary.range.to, "2026-07-02");
  assert.deepEqual(summary.totals, { jobs: 0, input_bytes: 0 });
  assert.ok(summary.days.every((day) => day.jobs === 0 && day.input_bytes === 0));
});

test("mapConsoleUsageSummary 支持非 7/30 天的自定义日期范围", () => {
  const summary = mapConsoleUsageSummary(
    [{ date: "2026-07-02", jobs: 4, input_bytes: 1024 }],
    { from: "2026-07-01", to: "2026-07-03", days: 3 }
  );

  assert.equal(summary.days.length, 3);
  assert.deepEqual(summary.range, { from: "2026-07-01", to: "2026-07-03", days: 3 });
  assert.deepEqual(summary.days[1], { date: "2026-07-02", jobs: 4, input_bytes: 1024 });
  assert.deepEqual(summary.totals, { jobs: 4, input_bytes: 1024 });
});

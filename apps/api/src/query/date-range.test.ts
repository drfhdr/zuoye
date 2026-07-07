import assert from "node:assert/strict";
import { test } from "node:test";

import {
  parseDateRangeQuery,
  type DateRangeQuery,
  resolveUsageSummaryRange,
  validateUsageSummaryRange
} from "./date-range.js";

const mustParseDateRange = (query: DateRangeQuery) => {
  const parsed = parseDateRangeQuery(query);
  assert.equal(parsed.ok, true);
  return parsed;
};

test("parseDateRangeQuery 解析 UTC 日期边界并让结束日期包含整天", () => {
  const parsed = parseDateRangeQuery({
    since: "2026-07-01",
    until: "2026-07-03"
  });

  assert.equal(parsed.ok, true);
  assert.equal(parsed.since?.toISOString(), "2026-07-01T00:00:00.000Z");
  assert.equal(parsed.untilExclusive?.toISOString(), "2026-07-04T00:00:00.000Z");
  assert.deepEqual(parsed.range, { from: "2026-07-01", to: "2026-07-03", days: 3 });
});

test("parseDateRangeQuery 支持只传起始或结束日期", () => {
  const sinceOnly = parseDateRangeQuery({ since: "2026-07-01" });
  const untilOnly = parseDateRangeQuery({ until: "2026-07-03" });

  assert.equal(sinceOnly.ok, true);
  assert.equal(sinceOnly.since?.toISOString(), "2026-07-01T00:00:00.000Z");
  assert.equal(sinceOnly.untilExclusive, undefined);
  assert.equal(sinceOnly.range, undefined);

  assert.equal(untilOnly.ok, true);
  assert.equal(untilOnly.since, undefined);
  assert.equal(untilOnly.untilExclusive?.toISOString(), "2026-07-04T00:00:00.000Z");
  assert.equal(untilOnly.range, undefined);
});

test("parseDateRangeQuery 拒绝非法日期和反向区间", () => {
  const invalid = parseDateRangeQuery({ since: "2026-02-30" });
  const reversed = parseDateRangeQuery({
    since: "2026-07-05",
    until: "2026-07-03"
  });

  assert.deepEqual(invalid, {
    ok: false,
    field: "since",
    detail: "since must be a YYYY-MM-DD date."
  });
  assert.deepEqual(reversed, {
    ok: false,
    field: "range",
    detail: "since must be before or equal to until."
  });
});

test("validateUsageSummaryRange 拒绝超过 366 天的范围", () => {
  const now = new Date("2026-07-10T12:00:00Z");
  const oversizedPair = resolveUsageSummaryRange(
    mustParseDateRange({ since: "0001-01-01", until: "9999-12-31" }),
    30,
    now
  );
  const oversizedSince = resolveUsageSummaryRange(
    mustParseDateRange({ since: "2020-01-01" }),
    30,
    now
  );
  const atLimit = resolveUsageSummaryRange(
    mustParseDateRange({ since: "2025-07-10", until: "2026-07-10" }),
    30,
    now
  );

  assert.deepEqual(validateUsageSummaryRange(oversizedPair), {
    ok: false,
    field: "range",
    detail: "range must cover at most 366 days."
  });
  assert.equal(validateUsageSummaryRange(oversizedSince)?.ok, false);
  assert.equal(atLimit.days, 366);
  assert.equal(validateUsageSummaryRange(atLimit), null);
});

test("resolveUsageSummaryRange 将日期筛选收敛为有限日期轴", () => {
  const now = new Date("2026-07-10T12:00:00Z");

  assert.deepEqual(
    resolveUsageSummaryRange(
      mustParseDateRange({ since: "2026-07-01", until: "2026-07-03" }),
      30,
      now
    ),
    { from: "2026-07-01", to: "2026-07-03", days: 3 }
  );
  assert.deepEqual(
    resolveUsageSummaryRange(mustParseDateRange({ since: "2026-07-08" }), 30, now),
    { from: "2026-07-08", to: "2026-07-10", days: 3 }
  );
  assert.deepEqual(
    resolveUsageSummaryRange(mustParseDateRange({ until: "2026-07-10" }), 7, now),
    { from: "2026-07-04", to: "2026-07-10", days: 7 }
  );
});

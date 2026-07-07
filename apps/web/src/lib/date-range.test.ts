import assert from "node:assert/strict";
import { test } from "node:test";

import {
  appendDateRangeParams,
  buildDateRangeHref,
  buildInternalQuery,
  labelForDateRange,
  parseDateRangeSearchParams
} from "./date-range";

test("parseDateRangeSearchParams 只保留真实存在的 YYYY-MM-DD 日期", () => {
  assert.deepEqual(
    parseDateRangeSearchParams({ since: "2026-07-01", until: "2026-07-03" }),
    { since: "2026-07-01", until: "2026-07-03" }
  );
  assert.deepEqual(parseDateRangeSearchParams({ since: "2026-7-1", until: "" }), {});
  assert.deepEqual(parseDateRangeSearchParams({ since: "2026-02-30" }), {});
  assert.deepEqual(
    parseDateRangeSearchParams({ since: "2026-07-05", until: "2026-07-03" }),
    {}
  );
});

test("appendDateRangeParams 复用日期范围查询参数", () => {
  const params = new URLSearchParams({ limit: "100" });

  appendDateRangeParams(params, { since: "2026-07-01", until: "2026-07-03" });

  assert.equal(params.toString(), "limit=100&since=2026-07-01&until=2026-07-03");
});

test("buildInternalQuery 跳过空日期范围参数", () => {
  assert.equal(
    buildInternalQuery({ limit: 100, status: undefined }, { since: "2026-07-01" }),
    "limit=100&since=2026-07-01"
  );
});

test("buildDateRangeHref 更新范围并清除互斥参数", () => {
  assert.equal(
    buildDateRangeHref({
      pathname: "/console/usage",
      searchParams: new URLSearchParams("days=7&foo=bar"),
      range: { since: "2026-07-01", until: "2026-07-03" },
      removeParams: ["days"]
    }),
    "/console/usage?foo=bar&since=2026-07-01&until=2026-07-03"
  );
});

test("labelForDateRange 输出当前筛选范围文案", () => {
  assert.equal(labelForDateRange({}), "全部时间");
  assert.equal(labelForDateRange({ since: "2026-07-01" }), "2026-07-01 之后");
  assert.equal(labelForDateRange({ until: "2026-07-03" }), "2026-07-03 之前");
  assert.equal(
    labelForDateRange({ since: "2026-07-01", until: "2026-07-03" }),
    "2026-07-01 至 2026-07-03"
  );
});

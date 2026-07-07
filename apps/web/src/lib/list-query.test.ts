import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildCursorListHref,
  buildPathWithQuery,
  parseListLimitParam
} from "./list-query.js";

test("web list query builder 序列化并清除空参数", () => {
  assert.equal(
    buildPathWithQuery("/console/redaction-jobs", {
      limit: 100,
      status: null,
      cursor: undefined
    }),
    "/console/redaction-jobs?limit=100"
  );
  assert.equal(
    buildPathWithQuery("/console/redaction-jobs", {
      limit: 2,
      status: "failed",
      cursor: "next/value"
    }),
    "/console/redaction-jobs?limit=2&status=failed&cursor=next%2Fvalue"
  );
});

test("status filter href 清除旧 cursor，下一页 href 保留 status", () => {
  assert.equal(
    buildCursorListHref("/console/redaction-jobs", { status: "failed", limit: 2 }),
    "/console/redaction-jobs?status=failed&limit=2"
  );
  assert.equal(
    buildCursorListHref("/console/redaction-jobs", {
      status: "failed",
      cursor: "cursor_1",
      limit: 2
    }),
    "/console/redaction-jobs?status=failed&cursor=cursor_1&limit=2"
  );
});

test("parseListLimitParam 仅保留 1 到 100", () => {
  assert.equal(parseListLimitParam(undefined), undefined);
  assert.equal(parseListLimitParam("2"), 2);
  assert.equal(parseListLimitParam("500"), 100);
  assert.equal(parseListLimitParam("0"), undefined);
  assert.equal(parseListLimitParam("abc"), undefined);
});

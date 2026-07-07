import test from "node:test";
import assert from "node:assert/strict";

import {
  parseRedactionStatusFilter,
  redactionStatusFilterHref
} from "./redaction-status-filters.js";

test("parses supported redaction status filters", () => {
  assert.equal(parseRedactionStatusFilter("queued"), "queued");
  assert.equal(parseRedactionStatusFilter("processing"), "processing");
  assert.equal(parseRedactionStatusFilter("unsupported"), "unsupported");
});

test("returns null for invalid redaction status filters", () => {
  assert.equal(parseRedactionStatusFilter("unknown"), null);
  assert.equal(parseRedactionStatusFilter(undefined), null);
});

test("builds status filter links without carrying stale cursors", () => {
  assert.equal(
    redactionStatusFilterHref("/console/redaction-jobs", "queued", {
      cursor: "old-cursor",
      limit: "20"
    }),
    "/console/redaction-jobs?status=queued&limit=20"
  );
  assert.equal(
    redactionStatusFilterHref("/admin/redaction-jobs", null, {
      cursor: "old-cursor",
      limit: "20"
    }),
    "/admin/redaction-jobs?limit=20"
  );
});

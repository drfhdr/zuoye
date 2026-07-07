import assert from "node:assert/strict";
import { test } from "node:test";

import { usageSummaryScopeConditions } from "./summary.js";

test("usageSummaryScopeConditions leaves admin summaries unscoped", () => {
  assert.equal(usageSummaryScopeConditions({}).length, 0);
});

test("usageSummaryScopeConditions scopes console summaries to account", () => {
  assert.equal(usageSummaryScopeConditions({ accountId: "acct_dev" }).length, 1);
});

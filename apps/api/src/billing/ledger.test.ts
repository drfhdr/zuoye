import assert from "node:assert/strict";
import { test } from "node:test";

import { createLedgerEntry, type CreateLedgerEntryInput } from "./ledger.js";

const baseInput: CreateLedgerEntryInput = {
  accountId: "acct_dev",
  tenantId: "tnt_dev",
  entryType: "manual_grant",
  deltaCredits: 100,
  sourceType: "manual_grant",
  idempotencyKey: "manual_grant:test"
};

const dbThatMustNotBeTouched = new Proxy(
  {},
  {
    get() {
      throw new Error("守卫失败前不应触达数据库");
    }
  }
) as never;

test("delta_credits 为 0 时拒绝", async () => {
  await assert.rejects(
    () => createLedgerEntry(dbThatMustNotBeTouched, { ...baseInput, deltaCredits: 0 }),
    /non-zero integer/
  );
});

test("delta_credits 非整数时拒绝", async () => {
  await assert.rejects(
    () => createLedgerEntry(dbThatMustNotBeTouched, { ...baseInput, deltaCredits: 1.5 }),
    /non-zero integer/
  );
});

test("idempotency_key 空白时拒绝", async () => {
  await assert.rejects(
    () => createLedgerEntry(dbThatMustNotBeTouched, { ...baseInput, idempotencyKey: "  " }),
    /must not be blank/
  );
});

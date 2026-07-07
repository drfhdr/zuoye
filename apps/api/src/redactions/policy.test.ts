import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveRedactionPolicy, serializePolicySummary } from "./policy.js";

test("省略 policy 时解析 ModeIO 默认策略", () => {
  const resolved = resolveRedactionPolicy(null);

  assert.equal(resolved.source, "modeio_default");
  assert.equal(resolved.version, "modeio-default-pii-v1");
  assert.deepEqual(resolved.enabled_categories, [
    "email",
    "phone",
    "id_number",
    "bank_card",
    "person_name",
    "address",
    "org"
  ]);
  assert.deepEqual(resolved.custom_terms, []);
});

test("request policy 省略 enabled_categories 时默认七类全开", () => {
  const resolved = resolveRedactionPolicy({ custom_terms: ["Phoenix"] });

  assert.equal(resolved.source, "request");
  assert.deepEqual(resolved.enabled_categories, [
    "email",
    "phone",
    "id_number",
    "bank_card",
    "person_name",
    "address",
    "org"
  ]);
  assert.deepEqual(resolved.custom_terms, ["Phoenix"]);
});

test("空数组表示只使用 custom_terms", () => {
  const resolved = resolveRedactionPolicy({
    enabled_categories: [],
    custom_terms: ["Phoenix"]
  });

  assert.deepEqual(resolved.enabled_categories, []);
});

test("policy summary 不回显 custom_terms 原文", () => {
  const summary = serializePolicySummary(
    resolveRedactionPolicy({ enabled_categories: ["email"], custom_terms: ["Phoenix"] })
  );

  assert.deepEqual(summary, {
    source: "request",
    version: "request-v1",
    enabled_categories: ["email"],
    custom_terms_count: 1
  });
  assert.equal("custom_terms" in summary, false);
});

import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";

import type { CreateInput } from "./create-input.js";
import { fingerprintCreateInput } from "./idempotency.js";

const makeInput = (overrides: Partial<CreateInput> = {}): CreateInput => ({
  inputSource: "text",
  inputType: "text",
  inputTypeHint: null,
  inputFilename: null,
  inputBytes: Buffer.from("redact ada@example.com", "utf8"),
  contentType: "text/plain",
  effectivePolicy: {
    source: "modeio_default",
    version: "modeio-default-pii-v1",
    enabled_categories: [
      "email",
      "phone",
      "id_number",
      "bank_card",
      "person_name",
      "address",
      "org"
    ],
    custom_terms: []
  },
  requestMetadata: null,
  ...overrides
});

test("metadata 不参与请求指纹", () => {
  const withoutMetadata = fingerprintCreateInput(makeInput());
  const withMetadata = fingerprintCreateInput(
    makeInput({ requestMetadata: { external_id: "retry-1", source: "sdk" } })
  );

  assert.equal(withoutMetadata, withMetadata);
});

test("输入内容变化改变指纹", () => {
  const original = fingerprintCreateInput(makeInput());
  const changed = fingerprintCreateInput(
    makeInput({ inputBytes: Buffer.from("different content", "utf8") })
  );

  assert.notEqual(original, changed);
});

test("effective policy 变化改变指纹", () => {
  const original = fingerprintCreateInput(makeInput());
  const changed = fingerprintCreateInput(
    makeInput({
      effectivePolicy: {
        source: "request",
        version: "request-v1",
        enabled_categories: ["email"],
        custom_terms: ["Phoenix"]
      }
    })
  );

  assert.notEqual(original, changed);
});

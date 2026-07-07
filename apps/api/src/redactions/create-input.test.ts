import assert from "node:assert/strict";
import { test } from "node:test";
import type { Context } from "hono";

import { parseCreateInput } from "./create-input.js";

const makeJsonContext = (body: Record<string, unknown>): Context =>
  ({
    req: {
      header: (name: string) =>
        name.toLowerCase() === "content-type" ? "application/json" : undefined,
      json: async () => body
    },
    json: (payload: unknown, status: number, headers?: HeadersInit) =>
      new Response(JSON.stringify(payload), { status, headers })
  }) as unknown as Context;

test("create request path accepts semantic built-in categories", async () => {
  const result = await parseCreateInput(
    makeJsonContext({
      input: {
        kind: "text",
        text: "客户张三住在上海市静安区江宁路218号1206室。",
        content_type: "text/plain"
      },
      policy: {
        enabled_categories: ["person_name", "address", "org"]
      }
    }),
    "req_semantic"
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.value.effectivePolicy.enabled_categories, [
      "person_name",
      "address",
      "org"
    ]);
  }
});

test("create request path rejects unknown built-in categories", async () => {
  const result = await parseCreateInput(
    makeJsonContext({
      input: {
        kind: "text",
        text: "hello",
        content_type: "text/plain"
      },
      policy: {
        enabled_categories: ["person_name", "unknown_category"]
      }
    }),
    "req_unknown"
  );

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.response.status, 400);
    const body = (await result.response.json()) as {
      code: string;
      details?: Array<{ field: string; code: string }>;
    };
    assert.equal(body.code, "VALIDATION_FAILED");
    assert.equal(body.details?.[0]?.field, "policy.enabled_categories.1");
  }
});

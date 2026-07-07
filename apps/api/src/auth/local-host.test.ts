import assert from "node:assert/strict";
import { test } from "node:test";

import { isLocalPublicApiHost } from "./local-host.js";

test("local public API host recognizes localhost, loopback IP, and IPv6 loopback", () => {
  assert.equal(isLocalPublicApiHost("http://localhost:8787"), true);
  assert.equal(isLocalPublicApiHost("http://127.0.0.1:8787"), true);
  assert.equal(isLocalPublicApiHost("http://[::1]:8787"), true);
});

test("local public API host rejects invalid and non-local URLs", () => {
  assert.equal(isLocalPublicApiHost("not-a-url"), false);
  assert.equal(isLocalPublicApiHost("https://api.modeio.example"), false);
});

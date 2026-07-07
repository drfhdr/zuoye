import assert from "node:assert/strict";
import { test } from "node:test";

import { contentDispositionAttachment } from "./service.js";

test("download Content-Disposition supports Chinese filenames", () => {
  const header = contentDispositionAttachment("合同.redacted.docx");

  assert.equal(
    header,
    "attachment; filename=\"redacted-output.docx\"; filename*=UTF-8''%E5%90%88%E5%90%8C.redacted.docx"
  );
  assert.equal(header.includes("合同"), false);
});

test("download Content-Disposition keeps ASCII filename fallback", () => {
  const header = contentDispositionAttachment("contract.redacted.pdf");

  assert.equal(
    header,
    "attachment; filename=\"contract.redacted.pdf\"; filename*=UTF-8''contract.redacted.pdf"
  );
});

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { highlightLine, type CodeLanguage } from "./highlight";

const renderLines = (language: CodeLanguage, lines: string[]) =>
  renderToStaticMarkup(
    <>
      {lines.map((line, index) => (
        <span key={index}>{highlightLine(line, language, String(index))}</span>
      ))}
    </>
  );

describe("highlightLine", () => {
  const examples = [
    {
      language: "bash" as const,
      lines: [
        "# create a job",
        'curl -X POST "https://api.example.test/v1/redactions" && sleep 2'
      ]
    },
    {
      language: "python" as const,
      lines: ["# create a job", "import requests", "timeout = 30", 'print("queued")']
    },
    {
      language: "javascript" as const,
      lines: [
        "// create a job",
        "const timeoutMs = 30000;",
        "await fetch(`${BASE_URL}/v1/redactions`);"
      ]
    }
  ];

  for (const { language, lines } of examples) {
    test(`marks comment, keyword, string, and number tokens for ${language}`, () => {
      const html = renderLines(language, lines);

      assert.match(html, /data-token="comment"/);
      assert.match(html, /data-token="keyword"/);
      assert.match(html, /data-token="string"/);
      assert.match(html, /data-token="number"/);
    });
  }
});

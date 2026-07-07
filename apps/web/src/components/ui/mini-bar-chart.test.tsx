import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { describe, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".module.css")) {
      return {
        format: "module",
        shortCircuit: true,
        source:
          "export default new Proxy({}, { get: (_target, property) => String(property) });"
      };
    }
    return nextLoad(url, context);
  }
});

const { MiniBarChart } = await import("./mini-bar-chart");

describe("MiniBarChart", () => {
  test("renders custom tooltip content instead of SVG title elements", () => {
    const html = renderToStaticMarkup(
      <MiniBarChart points={[{ label: "2026-07-06", value: 3 }]} />
    );

    assert.doesNotMatch(html, /<title>/);
    assert.match(html, /2026-07-06：3/);
  });

  test("uses point valueLabel for tooltip display text", () => {
    const html = renderToStaticMarkup(
      <MiniBarChart points={[{ label: "2026-07-06", value: 2048, valueLabel: "2.0 KB" }]} />
    );

    assert.match(html, /2026-07-06：2.0 KB/);
  });

  test("keeps individual bars out of the tab order", () => {
    const html = renderToStaticMarkup(
      <MiniBarChart points={[{ label: "2026-07-06", value: 3 }]} />
    );

    assert.doesNotMatch(html, /tabindex="0"/);
  });

  test("uses percentage positioning variables for dense ranges", () => {
    const points = Array.from({ length: 366 }, (_item, index) => ({
      label: `2026-${String(index + 1).padStart(3, "0")}`,
      value: index
    }));
    const html = renderToStaticMarkup(<MiniBarChart points={points} />);

    assert.match(html, /--bar-left:/);
    assert.match(html, /--bar-width:/);
    assert.doesNotMatch(html, /--bar-left:NaN/);
    assert.doesNotMatch(html, /--bar-width:NaN/);
  });
});

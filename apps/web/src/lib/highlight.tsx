import React, { type ReactNode } from "react";

// 轻量语法着色：覆盖接入引导代码块需要的注释、关键字、字符串和数字。
// 升级为完整语法高亮时同步 docs/product/web-design.md。

export type CodeLanguage = "bash" | "python" | "javascript" | "json";
type TokenType = "comment" | "keyword" | "number" | "string";

const COMMENT_PREFIX: Record<CodeLanguage, string | null> = {
  bash: "#",
  python: "#",
  javascript: "//",
  json: null
};

const STRING_QUOTES: Record<CodeLanguage, string[]> = {
  bash: ["\"", "'"],
  python: ["\"", "'"],
  javascript: ["\"", "'", "`"],
  json: ["\""]
};

const KEYWORDS: Record<CodeLanguage, string[]> = {
  bash: ["curl", "GET", "POST", "sleep"],
  python: [
    "False",
    "None",
    "True",
    "as",
    "await",
    "def",
    "else",
    "for",
    "from",
    "if",
    "import",
    "in",
    "print",
    "return",
    "while"
  ],
  javascript: [
    "JSON",
    "await",
    "async",
    "const",
    "else",
    "fetch",
    "if",
    "let",
    "return",
    "then",
    "var"
  ],
  json: ["false", "null", "true"]
};

const NUMBER_PATTERN = "\\b\\d+(?:\\.\\d+)?\\b";

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const TOKEN_PATTERN: Record<CodeLanguage, RegExp> = Object.fromEntries(
  (Object.keys(KEYWORDS) as CodeLanguage[]).map((language) => {
    const keywordPattern = KEYWORDS[language].map(escapeRegExp).join("|");
    return [
      language,
      new RegExp(`\\b(?:${keywordPattern})\\b|${NUMBER_PATTERN}`, "g")
    ];
  })
) as Record<CodeLanguage, RegExp>;

const SPECIAL_PATTERN: Record<CodeLanguage, RegExp> = Object.fromEntries(
  (Object.keys(STRING_QUOTES) as CodeLanguage[]).map((language) => {
    const commentPrefix = COMMENT_PREFIX[language];
    const pattern = [
      commentPrefix ? escapeRegExp(commentPrefix) : null,
      ...STRING_QUOTES[language].map(escapeRegExp)
    ]
      .filter(Boolean)
      .join("|");

    return [language, new RegExp(pattern)];
  })
) as Record<CodeLanguage, RegExp>;

const tokenSpan = (
  text: string,
  key: string,
  token?: TokenType
): ReactNode => (
  <span key={key} data-token={token}>
    {text}
  </span>
);

const readStringEnd = (line: string, start: number, quote: string): number => {
  let index = start + 1;
  while (index < line.length) {
    if (line[index] === "\\") {
      index += 2;
      continue;
    }
    if (line[index] === quote) {
      return index + 1;
    }
    index += 1;
  }
  return line.length;
};

const highlightPlainText = (
  text: string,
  language: CodeLanguage,
  keyPrefix: string
): ReactNode[] => {
  const pattern = TOKEN_PATTERN[language];
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let partIndex = 0;

  pattern.lastIndex = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      nodes.push(tokenSpan(text.slice(lastIndex, index), `${keyPrefix}-${partIndex++}`));
    }

    const value = match[0];
    nodes.push(
      tokenSpan(
        value,
        `${keyPrefix}-${partIndex++}`,
        /^\d/.test(value) ? "number" : "keyword"
      )
    );
    lastIndex = index + value.length;
  }

  if (lastIndex < text.length) {
    nodes.push(tokenSpan(text.slice(lastIndex), `${keyPrefix}-${partIndex++}`));
  }

  return nodes;
};

export const highlightLine = (
  line: string,
  language: CodeLanguage,
  lineKey: string
): ReactNode => {
  const commentPrefix = COMMENT_PREFIX[language];
  const quotes = STRING_QUOTES[language];
  const nodes: ReactNode[] = [];
  let index = 0;
  let partIndex = 0;

  while (index < line.length) {
    if (commentPrefix && line.startsWith(commentPrefix, index)) {
      nodes.push(tokenSpan(line.slice(index), `${lineKey}-${partIndex++}`, "comment"));
      break;
    }

    const quote = quotes.find((candidate) => line[index] === candidate);
    if (quote) {
      const end = readStringEnd(line, index, quote);
      nodes.push(tokenSpan(line.slice(index, end), `${lineKey}-${partIndex++}`, "string"));
      index = end;
      continue;
    }

    const nextSpecial = line.slice(index + 1).search(SPECIAL_PATTERN[language]);
    const end = nextSpecial === -1 ? line.length : index + 1 + nextSpecial;
    nodes.push(
      ...highlightPlainText(line.slice(index, end), language, `${lineKey}-${partIndex++}`)
    );
    index = end;
  }

  return nodes;
};

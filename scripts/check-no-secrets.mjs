#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync } from "node:fs";

// -co --exclude-standard：已跟踪 + 未跟踪（未忽略）文件都扫，新文件在提交前就被拦截。
const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], {
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);

const patterns = [
  { name: "private key", regex: /-----BEGIN (?:RSA |EC |OPENSSH |)?PRIVATE KEY-----/ },
  { name: "GitHub token", regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}\b/ },
  { name: "GitHub fine-grained token", regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { name: "OpenAI-style API key", regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/ },
  { name: "Stripe API key", regex: /\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b/ },
  { name: "ModeIO API key", regex: /\bmk_(?:live|test)_[A-Za-z0-9-]{6,}_[A-Za-z0-9-]{16,}\b/ },
  { name: "Google API key", regex: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { name: "JWT", regex: /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  { name: "AWS access key", regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "Tencent Cloud secret id", regex: /\bAKID[A-Za-z0-9]{13,}\b/ },
  { name: "Slack bot token", regex: /\bxoxb-[A-Za-z0-9-]{20,}\b/ }
];

// 文档化的占位/示例 key，不是真实凭证。
const allowedMatches = new Set([
  "mk_test_localdev_devsecret000000000000000000000000",
  "mk_live_8fK2aB9c_3xR7zQ1m4nP8wL6vT0sD5gH2jK9bC4f"
]);

let failed = false;

for (const file of files) {
  if (!existsSync(file)) {
    continue;
  }
  // 跳过符号链接与目录（如 .claude/skills 链接），只扫常规文件。
  if (!lstatSync(file).isFile()) {
    continue;
  }

  const content = readFileSync(file, "utf8");
  for (const pattern of patterns) {
    const match = pattern.regex.exec(content);
    if (match && !allowedMatches.has(match[0])) {
      console.error(`${file}: possible ${pattern.name}: ${match[0]}`);
      failed = true;
    }
  }
}

if (failed) {
  process.exit(1);
}

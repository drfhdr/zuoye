#!/usr/bin/env node
// 架构不变量的机械检查（docs/architecture/invariants.md 的可执行形式）。
//  - 不变量 5（单写者）：workers/ 不得出现 usage_record / credit_ledger_entry 表名；
//  - 不变量 6（web 经 apps/api）：apps/web/ 不得 import 数据库或对象存储客户端。
// 在仓库根目录执行。

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], {
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);

const errors = [];

// ---- 不变量 5：worker 单写者边界 ----
const BILLING_TABLES = /\b(usage_record|credit_ledger_entry)\b/;
for (const file of files) {
  if (!file.startsWith("workers/") || !existsSync(file)) continue;
  if (!/\.(py|sql)$/.test(file)) continue;
  const match = BILLING_TABLES.exec(readFileSync(file, "utf8"));
  if (match) {
    errors.push(
      `${file}: 引用计费表 ${match[1]} —— 违反 invariants.md 第 5 条（UsageRecord/CreditLedgerEntry 仅由 apps/api 写入）。` +
        `修复方式：worker 只写 job 行；结算逻辑放到 apps/api/src/billing/settlement.ts。`
    );
  }
}

// ---- 不变量 6：web 只经 apps/api ----
const FORBIDDEN_WEB_IMPORTS = [
  { name: "postgres", regex: /from\s+["']postgres["']|require\(["']postgres["']\)/ },
  { name: "drizzle-orm", regex: /from\s+["']drizzle-orm|require\(["']drizzle-orm/ },
  { name: "@aws-sdk", regex: /from\s+["']@aws-sdk|require\(["']@aws-sdk/ },
  { name: "apps/api 内部模块", regex: /from\s+["'][^"']*api\/src\/(db|storage|billing)\// }
];
for (const file of files) {
  if (!file.startsWith("apps/web/") || !existsSync(file)) continue;
  if (!/\.(ts|tsx|mjs|js)$/.test(file)) continue;
  const content = readFileSync(file, "utf8");
  for (const forbidden of FORBIDDEN_WEB_IMPORTS) {
    if (forbidden.regex.test(content)) {
      errors.push(
        `${file}: import ${forbidden.name} —— 违反 invariants.md 第 6 条（客户控制台和内部管理后台只通过 apps/api 读写）。` +
          `修复方式：数据经 /console/* 或 /admin/* internal API 获取，见 apps/web/src/api-client/。`
      );
    }
  }
}

// ---- 设计 token 强制：web 样式只消费 globals.css 里的变量 ----
const HEX_COLOR = /#[0-9a-fA-F]{3,8}\b/;
for (const file of files) {
  if (!file.startsWith("apps/web/") || !existsSync(file)) continue;
  if (!file.endsWith(".css") || file.endsWith("app/globals.css")) continue;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    if (HEX_COLOR.test(line)) {
      errors.push(
        `${file}:${index + 1}: 样式文件出现 hex 色值 —— 违反 web-design.md 禁令（组件只消费设计 token）。` +
          `修复方式：改用 var(--color-*)；缺 token 先补 docs/product/web-design.md。`
      );
    }
  });
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("check:boundaries 通过：单写者、web 依赖方向与设计 token 边界完好。");

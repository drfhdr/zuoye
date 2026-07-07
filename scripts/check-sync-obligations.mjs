#!/usr/bin/env node
// 同步义务警告（warn-only，永不失败）：docs/change-routing.md 变更归属矩阵中
// 最高价值映射的 diff 检查。改了左侧路径却没碰右侧事实源时，输出 GitHub
// ::warning 注解提醒；是否需要同步由作者按矩阵判断，PR 中说明原因即可。
// 用法：node scripts/check-sync-obligations.mjs [base-ref]（默认 origin/main）。

import { execSync } from "node:child_process";

const baseRef = process.argv[2] ?? "origin/main";

let changedFiles;
try {
  changedFiles = execSync(`git diff --name-only ${baseRef}...HEAD`, {
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
} catch {
  console.log(`check-sync-obligations: 无法对比 ${baseRef}，跳过。`);
  process.exit(0);
}

const OBLIGATIONS = [
  {
    when: /^packages\/contracts\/openapi\.yaml$/,
    expect: ["docs/contracts/redact-api.md"],
    note: "Public 契约变化通常需要同步 docs/contracts/redact-api.md",
  },
  {
    when: /^packages\/contracts\/openapi\.internal\.yaml$/,
    expect: ["docs/contracts/console-api.md"],
    note: "Internal 契约变化通常需要同步 docs/contracts/console-api.md",
  },
  {
    when: /^packages\/contracts\/schemas\/internal\/.*\.json$/,
    expect: ["docs/designs/api-gateway-job-flow.md"],
    note: "内部共享形状变化通常需要同步 docs/designs/api-gateway-job-flow.md",
  },
  {
    when: /^(workers|engines)\/(?!.*\/tests\/).*\.py$/,
    expect: ["docs/current-state.md"],
    note: "worker/engine 行为变化通常需要同步 docs/current-state.md 状态表",
  },
  {
    when: /^apps\/api\/src\/db\/(migrations\/|schema\.ts)/,
    expect: ["docs/designs/data-model.md"],
    note: "数据库形状变化通常需要同步 docs/designs/data-model.md",
  },
];

let warned = 0;
for (const obligation of OBLIGATIONS) {
  const triggered = changedFiles.filter((file) => obligation.when.test(file));
  if (triggered.length === 0) continue;
  if (obligation.expect.some((doc) => changedFiles.includes(doc))) continue;
  warned += 1;
  console.log(
    `::warning ::${obligation.note}（本次改动：${triggered.slice(0, 5).join("、")}）。完整矩阵见 docs/change-routing.md；不需要同步时在 PR 中说明原因。`
  );
}

console.log(
  warned > 0
    ? `check-sync-obligations: ${warned} 条同步提醒（warn-only，不阻塞）。`
    : "check-sync-obligations: 无同步提醒。"
);

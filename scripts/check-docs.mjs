#!/usr/bin/env node
// 文档语料库检查器。规则：
//  1. markdown 相对链接目标存在；
//  2. docs/ 文件在 documentation-model.md 文件归类中精确注册（文件、目录前缀或 AGENTS.md 基名）；
//  3. 行内代码里的仓库路径必须存在；`x.md` 形式的文档引用必须改用 markdown 链接；
//  4. docs/ 长期文档必须有入站链接（豁免 AGENTS.md、_template.md、start-here.md）；
//  5. decision-log 编号唯一递增；decision-notes 被 decision-log 链接；「取代」引用可解析；
//  6. current-state 状态表：状态枚举、能力名唯一、证据列非空；
//  7. change-routing 引用的验证命令存在（npm scripts 与 ./scripts/*）；
//  8. source-index 最后检查日期超过 180 天 -> warning；
//  9. 根 AGENTS.md 行数 <= 40（指令预算）；
// 10. language-rules 禁语不得出现在文档正文。
// 在仓库根目录执行。start-here.md 豁免规则 3/4/10（声明为一次性快照）。

import { execSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const errors = [];
const warnings = [];
const repoPath = (filePath) => filePath.split(path.sep).join("/");

// 未来目标路径可临时登记在这里，落地后移除。
const ALLOWED_MISSING_PATHS = [];

const files = execSync('git ls-files -co --exclude-standard "*.md"', {
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);

const gitModes = new Map(
  execSync("git ls-files --stage", { encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^(\d{6}) [0-9a-f]+ \d\t(.+)$/);
      return match ? [match[2], match[1]] : null;
    })
    .filter(Boolean)
);
const isExecutable = (repoRelativePath, absolutePath) =>
  (gitModes.get(repoRelativePath) ?? "").endsWith("755") ||
  Boolean(statSync(absolutePath).mode & 0o111);

const read = (file) => readFileSync(path.join(repoRoot, file), "utf8");
const stripFences = (text) => text.replace(/```[\s\S]*?```/g, "");

const LINK_RE = /\[[^\]]*\]\(([^)\s]+)\)/g;
const CODE_RE = /`([^`\n]+)`/g;
const CODE_EXTENSIONS = new Set([
  "ts", "tsx", "js", "mjs", "cjs", "py", "json", "yaml", "yml",
  "sql", "sh", "rb", "svg", "txt", "example", "toml"
]);

const isStartHere = (file) => path.basename(file) === "start-here.md";

// ---- 规则 1 + 入站链接图（供规则 4/5 使用） ----
const inboundLinks = new Map();
const linkTargetsByFile = new Map();

for (const file of files) {
  const stripped = stripFences(read(file));
  const targets = new Set();
  for (const match of stripped.matchAll(LINK_RE)) {
    const target = match[1];
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const clean = decodeURI(target.split("#")[0]);
    if (!clean) continue;
    const resolved = path.resolve(repoRoot, path.dirname(file), clean);
    if (!existsSync(resolved)) {
      errors.push(`${file}: 链接目标不存在 -> ${target}`);
      continue;
    }
    const rel = repoPath(path.relative(repoRoot, resolved));
    targets.add(rel);
    if (rel.endsWith(".md") && rel !== file) {
      inboundLinks.set(rel, (inboundLinks.get(rel) ?? 0) + 1);
    }
  }
  linkTargetsByFile.set(file, targets);
}

// ---- 规则 3：行内代码路径 ----
const looksLikePath = (token) => {
  if (/[\s{}<>*|]/.test(token)) return false;
  if (token.startsWith("/") || token.includes("://")) return false;
  if (token.startsWith("./") || token.startsWith("../")) return true;
  if (!token.includes("/")) return false;
  if (token.endsWith("/")) {
    // 单段目录名（`docs/`、对象存储前缀 `redactions/`、刻意不存在的 `infra/`）语义含糊，跳过。
    return token.slice(0, -1).includes("/");
  }
  const ext = token.split("#")[0].split(".").pop();
  return CODE_EXTENSIONS.has(ext);
};

for (const file of files) {
  if (isStartHere(file)) continue;
  const stripped = stripFences(read(file));
  for (const match of stripped.matchAll(CODE_RE)) {
    const token = match[1];
    if (token.endsWith(".md") && token.includes("/")) {
      errors.push(`${file}: 文档引用必须用 markdown 链接，不用行内代码 -> \`${token}\``);
      continue;
    }
    if (!looksLikePath(token)) continue;
    const clean = token.split("#")[0];
    if (ALLOWED_MISSING_PATHS.includes(clean)) continue;
    const fromFile = path.resolve(repoRoot, path.dirname(file), clean);
    const fromRoot = path.resolve(repoRoot, clean);
    if (!existsSync(fromFile) && !existsSync(fromRoot)) {
      errors.push(`${file}: 行内代码路径不存在 -> \`${token}\``);
    }
  }
}

// ---- 规则 2：docs/ 注册表精确匹配 ----
const modelFile = "docs/documentation-model.md";
const modelText = read(modelFile);
const registrySection = modelText.match(/## 文件归类([\s\S]*?)\n## /);
if (!registrySection) {
  errors.push(`${modelFile}: 找不到「文件归类」表，注册检查无法执行`);
} else {
  const allowedFiles = new Set();
  const allowedDirs = new Set();
  const rows = registrySection[1].split("\n").filter((line) => line.startsWith("|"));
  for (const row of rows) {
    const firstCell = row.split("|")[1] ?? "";
    for (const link of firstCell.matchAll(LINK_RE)) {
      const resolved = path.resolve(repoRoot, "docs", link[1]);
      allowedFiles.add(repoPath(path.relative(repoRoot, resolved)));
    }
    for (const code of firstCell.matchAll(CODE_RE)) {
      const token = code[1];
      if (!token.endsWith("/")) continue;
      const resolved = path.resolve(repoRoot, "docs", token);
      allowedDirs.add(repoPath(path.relative(repoRoot, resolved)));
    }
  }
  for (const file of files) {
    if (!file.startsWith("docs/")) continue;
    if (path.basename(file) === "AGENTS.md") continue;
    const registered =
      allowedFiles.has(file) ||
      [...allowedDirs].some((dir) => file.startsWith(`${dir}/`));
    if (!registered) {
      errors.push(
        `${file}: 未在 ${modelFile} 的文件归类中注册（需要精确的文件行或所在目录行）`
      );
    }
  }
}

// ---- 规则 4：孤儿检测 ----
for (const file of files) {
  if (!file.startsWith("docs/")) continue;
  const base = path.basename(file);
  if (base === "AGENTS.md" || base === "_template.md" || isStartHere(file)) continue;
  if (!inboundLinks.has(file)) {
    errors.push(`${file}: 没有任何入站链接，已从导航体系脱落`);
  }
}

// ---- 规则 5：决策完整性 ----
const decisionLogFile = "docs/records/decision-log.md";
const decisionLog = read(decisionLogFile);
const decisionIds = [...decisionLog.matchAll(/^## (D\d{3}) /gm)].map((m) => m[1]);
const seenIds = new Set();
let previousNumber = 0;
for (const id of decisionIds) {
  if (seenIds.has(id)) {
    errors.push(`${decisionLogFile}: 决策编号重复 -> ${id}`);
  }
  seenIds.add(id);
  const number = Number.parseInt(id.slice(1), 10);
  if (number <= previousNumber) {
    errors.push(`${decisionLogFile}: 决策编号未递增 -> ${id}`);
  }
  previousNumber = number;
}
for (const match of decisionLog.matchAll(/被\s*(D\d{3})\s*取代|由\s*(D\d{3})\s*调整|Superseded by (D\d{3})/g)) {
  const target = match[1] ?? match[2] ?? match[3];
  if (!seenIds.has(target)) {
    errors.push(`${decisionLogFile}: 取代引用指向不存在的决策 -> ${target}`);
  }
}
const noteFiles = files.filter((f) =>
  /^docs\/records\/decision-notes\/\d{4}-.+\.md$/.test(f)
);
const decisionLogTargets = linkTargetsByFile.get(decisionLogFile) ?? new Set();
for (const note of noteFiles) {
  if (!decisionLogTargets.has(note)) {
    errors.push(`${decisionLogFile}: 未链接 decision note -> ${note}`);
  }
}

// ---- 规则 6：current-state 状态表 ----
const stateFile = "docs/current-state.md";
const stateText = read(stateFile);
const VALID_STATUSES = new Set(["已落地", "部分接通", "未落地"]);
const stateSection = stateText.match(/## 状态表([\s\S]*?)\n## /);
if (!stateSection) {
  errors.push(`${stateFile}: 找不到「状态表」，表检查无法执行`);
} else {
  const capabilities = new Set();
  for (const row of stateSection[1].split("\n")) {
    if (!row.startsWith("|")) continue;
    const cells = row.split("|").map((cell) => cell.trim());
    if (cells.length < 5) continue;
    const [, capability, status, , evidence] = cells;
    if (capability === "能力" || /^-+$/.test(capability)) continue;
    if (!VALID_STATUSES.has(status)) {
      errors.push(`${stateFile}: 状态值不在枚举内 -> ${capability}: ${status}`);
    }
    if (capabilities.has(capability)) {
      errors.push(`${stateFile}: 能力行重复 -> ${capability}`);
    }
    capabilities.add(capability);
    if (!evidence) {
      errors.push(`${stateFile}: 证据列为空 -> ${capability}`);
    }
  }
}

// ---- 规则 7：change-routing 验证命令存在 ----
const routingText = read("docs/change-routing.md");
const packageScripts = JSON.parse(read("package.json")).scripts ?? {};
for (const match of routingText.matchAll(/`npm run ([a-z:@\w-]+)`/g)) {
  if (!(match[1] in packageScripts)) {
    errors.push(`docs/change-routing.md: npm script 不存在 -> npm run ${match[1]}`);
  }
}
for (const match of routingText.matchAll(/`\.\/scripts\/([\w-]+)`/g)) {
  const scriptPath = path.join(repoRoot, "scripts", match[1]);
  if (!existsSync(scriptPath)) {
    errors.push(`docs/change-routing.md: 脚本不存在 -> ./scripts/${match[1]}`);
  } else if (!isExecutable(`scripts/${match[1]}`, scriptPath)) {
    errors.push(`docs/change-routing.md: 脚本不可执行 -> ./scripts/${match[1]}`);
  }
}

// ---- 规则 8：source-index 复查过期（warning） ----
const RECHECK_LIMIT_DAYS = 180;
const sourceIndexText = read("docs/records/source-index.md");
for (const match of sourceIndexText.matchAll(/最后检查: (\d{4}-\d{2}-\d{2})/g)) {
  const ageDays = (Date.now() - new Date(match[1]).getTime()) / 86400000;
  if (ageDays > RECHECK_LIMIT_DAYS) {
    warnings.push(
      `docs/records/source-index.md: 最后检查 ${match[1]} 已超过 ${RECHECK_LIMIT_DAYS} 天，按复查触发条件重新核对`
    );
  }
}

// ---- 规则 9：根 AGENTS.md 行数预算 ----
const AGENTS_LINE_BUDGET = 40;
const agentsLines = read("AGENTS.md").trimEnd().split("\n").length;
if (agentsLines > AGENTS_LINE_BUDGET) {
  errors.push(
    `AGENTS.md: ${agentsLines} 行，超过 ${AGENTS_LINE_BUDGET} 行指令预算；新增规则应进 change-routing.md、documentation-model.md 或检查脚本`
  );
}

// ---- 规则 10：language-rules 禁语 ----
const BANNED_PHRASES = [
  "一句话总结", "一句话原则", "简单来说", "换句话说",
  "为了方便理解", "你可以先把它理解成", "我们可以这样看"
];
for (const file of files) {
  if (file === "docs/language-rules.md" || isStartHere(file)) continue;
  const inScope =
    file.startsWith("docs/") || file === "README.md" || path.basename(file) === "AGENTS.md";
  if (!inScope) continue;
  const stripped = stripFences(read(file));
  for (const phrase of BANNED_PHRASES) {
    if (stripped.includes(phrase)) {
      errors.push(`${file}: 出现 language-rules 禁语 -> ${phrase}`);
    }
  }
}

// ---- 输出 ----
for (const warning of warnings) {
  console.warn(`WARN ${warning}`);
}
if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(
  `check:docs 通过：${files.length} 个 markdown 文件${warnings.length > 0 ? `（${warnings.length} 条警告）` : ""}`
);

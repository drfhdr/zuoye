# 当前基线

本页回答「某个能力现在做没做、做到哪、怎么验证」。ModeIO 当前有一条本地可跑的 Redact 主链路；文本与 Markdown 规则脱敏已接入，文档格式在安全管线接入前不返回未脱敏输出。

## 维护规则

- 每个能力一行，只在状态表出现一次。运行状态变化时修改对应行的状态、形态和证据列，不新增叙述段落或新表。
- 状态取值：
  - `已落地`：有可运行代码，证据列指向代码入口或验证命令。
  - `部分接通`：有可运行代码，缺口在形态列写明。
  - `未落地`：只有目标和设计，没有 runtime、DB、route 或页面；证据列指向承载目标的文档。
- 新增能力行使用模块或能力名，口径对齐 [architecture/module-ownership.md](./architecture/module-ownership.md)。
- 删行的唯一情形：对应模块或能力从仓库移除。
- 触发本页更新的变更类型见 [change-routing.md](./change-routing.md) 的变更归属表。

## 状态表

| 能力 | 状态 | 当前形态与缺口 | 证据 |
|---|---|---|---|
| Public Redact API（创建、查询、下载） | 已落地 | canonical envelope 两种 create shape、必带幂等键、policy 解析、创建幂等校验。 | `apps/api/src/redactions/`、`./scripts/smoke` |
| 支持的输入类型 | 已落地 | JSON text、`.txt`、Markdown、DOCX、带文字层 PDF、PPTX。 | `apps/api/src/redactions/create-input.ts` |
| API Key 认证 | 已落地 | SHA-256 哈希查找、前缀展示、限流更新 `last_used_at`。 | `apps/api/src/auth/api-key.ts` |
| 签名下载 URL | 已落地 | `/download` 接受 Bearer 或 HMAC token 双凭证；token 有效期绑定输出过期时间。 | `apps/api/src/redactions/download-token.ts`、`./scripts/smoke` |
| 维护循环 | 已落地 | 每轮 settle -> expire -> 毒 job 判定 -> 幂等记录清理；单 job 读保留即时结算。 | `apps/api/src/platform/maintenance.ts`、`./scripts/smoke` |
| Redact worker | 已落地 | SKIP LOCKED 领取、attempt 上限、internal schema 校验、读写对象存储、写终态、best-effort 删输入。 | `workers/redact/main.py` |
| Worker-engine 契约 | 已落地 | engine request/result schema + Python wrapper；原始 bytes 走进程内参数，不进 JSON schema。 | `engines/redact/contract.py`、`packages/contracts/schemas/internal/` |
| Redact engine | 部分接通 | 文本/Markdown 规则引擎已接入：email、phone、中国居民身份证号、银行卡号和 `custom_terms` 生成不可逆 mask，并做输出后验证。DOCX/PPTX 安全管线已接入正文、表格、页眉页脚或备注、属性的 OOXML 回写和 ZIP/XML 泄漏验证；DOCX 批注、修订记录、嵌入对象和 PPTX 嵌入/图表等高风险结构返回 `unsupported`。PDF 在安全管线接入前返回 `unsupported`，不返回未脱敏文件。 | `engines/redact/redact.py`、`engines/redact/detectors/`、`engines/redact/masking.py`、`engines/redact/verify.py`、`engines/redact/pipelines/text.py`、`engines/redact/pipelines/docx.py`、`engines/redact/pipelines/pptx.py`、`engines/redact/pipelines/ooxml.py`、`engines/redact/tests/test_manifest_acceptance.py`、`engines/redact/tests/test_ooxml_pipelines.py` |
| Console/Admin read API 与 API Key 管理 | 已落地 | 纯读列表和详情、Redaction job 列表 cursor pagination、console/admin usage 按日聚合 summary、usage/ledger 日期范围筛选、admin 行带 account 归属投影、console API Key create/disable。 | `apps/api/src/console/routes.ts`、`apps/api/src/admin/routes.ts` |
| Session 认证 | 已落地 | Better Auth 挂载 `/auth/*`；console/admin guard 优先真实 session，本地无 session 时回退 dev session；Web 登录页未落地。 | `apps/api/src/auth/modeio-auth.ts`、`apps/api/src/auth/session-guard.ts`、`./scripts/smoke` |
| Web 客户控制台 / 内部管理后台 | 部分接通 | 第一版产品骨架：15 个中文页面（概览指标卡与 console/admin 用量柱状图、任务列表/详情/下载、用量、账本、接入引导、admin 全域视图），usage/ledger 提供日期范围选择器，API Key 创建/停用经 Server Action；登录页、支付、试跑未落地。 | `apps/web/` |
| 结算与扣费 | 部分接通 | 终态 job 幂等写 `UsageRecord` 并置 `settled_at`；charge policy 未配置，不写扣费账本；create 准入 gate 未启用（语义见 decision-log D035）。 | `apps/api/src/billing/settlement.ts`、`./scripts/smoke` |
| 临时文件生命周期 | 部分接通 | 输出过期时间、expired 状态转换、worker 删输入已落地；对象存储 lifecycle 硬删除兜底规则未配置。 | `apps/api/src/platform/maintenance.ts`、`workers/redact/main.py` |
| Dify adapter | 已落地 | Dify plugin skeleton、provider credentials、`redact_text` / `redact_file` 经 public API create、poll、download 并返回 Dify text/blob + JSON 元数据；package 发布未纳入当前范围。 | `adapters/dify-redact/`、`npm run test:python`、`dify plugin package adapters/dify-redact --output_path <temp>.difypkg` |
| 支付、手动额度发放、审计日志 | 未落地 | 没有 runtime、internal API contract、DB 表或页面。 | [designs/billing-credit-ledger.md](./designs/billing-credit-ledger.md)、[product/admin-console.md](./product/admin-console.md) |
| 本地开发与数据脚本 | 已落地 | bootstrap、dev、reset-dev-data、seed-demo（真实 API 造 9 job，dev-only 补 failed/expired 终态和日期铺散）、smoke（前后 reset）。 | `scripts/` |

## 当前可跑链路

```text
直接 API 或 adapter 请求
  -> apps/api 创建 Postgres job 和 input object
  -> workers/redact 领取 job
  -> engines/redact 对文本/Markdown/DOCX/PPTX 执行规则检测、mask 和输出验证；未接入的 PDF 返回 unsupported
  -> worker 写 output object 或 terminal error，best-effort 删除 input object
  -> apps/api 维护循环做 usage-only settlement、completed 过期转 expired
  -> apps/api 提供 status/download（Bearer 或签名 token），单 job 读即时结算
  -> 客户控制台和内部管理后台 read API 纯读展示 jobs、usage 和 ledger
```

主链路验证命令是 `./scripts/smoke`；覆盖清单以 [delivery/testing-strategy.md](./delivery/testing-strategy.md) 为准。

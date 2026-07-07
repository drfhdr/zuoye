# 测试策略

协作需要的测试证据口径如下。具体测试用例放在对应模块或实现 PR 中。

## 固定检查

默认收尾命令：

```sh
npm run check
git diff --check
```

`npm run check` 覆盖：

- Markdown、JSON Schema 和 OpenAPI 基础解析；
- 文档语料库 lint（`npm run check:docs`：链接、归类注册、行内路径、孤儿、决策编号、current-state 状态表、验证命令存在、language-rules 禁语、AGENTS.md 行数预算）；
- 架构边界检查（`npm run check:boundaries`：worker 单写者、web 依赖方向）；
- OpenAPI 结构校验、当前 paths/schema/`bearerAuth` 存在、`/v1` security 非空、JSON media type 必带 example 且与 schema 一致（`npm run lint:openapi`）；
- TS 单元测试（`npm run test:node`：policy 解析、幂等指纹、presenter、下载 token、web 轻量语法高亮，以及 presenter/projection 输出对 OpenAPI 契约的响应形状测试）；
- Python 单元测试（`npm run test:python`：engine 契约、文本与 OOXML 管线、span 合并、规则检测器、输出验证、worker 纯函数、Dify adapter mocked ModeIO API 测试；manifest 验收套件启用 txt/markdown/DOCX/PPTX，并断言 PDF `unsupported`）；
- TypeScript typecheck；
- Next.js web build；
- Python compile、adapter AST import 白名单和 worker-engine wrapper 检查；
- secret scan（含 ModeIO 自有 `mk_` key 格式）。

`git diff --check` 覆盖 whitespace 检查。

## Redact 验证

Redact 主链路共享验证命令：

```sh
./scripts/smoke
```

它覆盖本地 Postgres、MinIO、`apps/api`、`workers/redact`、JSON text create、multipart `request` + `file` create、policy default/request summary、文本输出不含已知敏感值并含 mask token、custom_terms 与内置类别重叠时使用 `custom_term` token、DOCX/PPTX 提交后 completed 且下载包不含已识别邮箱、PDF 提交后返回 `unsupported` 且不返回 `output_file`、轮询、Bearer 与签名 token 两种下载、篡改 token 拒绝、Redaction 必填幂等键、幂等 replay/conflict、同 key 不同 metadata 重放不冲突、维护循环的 expired 转换、usage-only settlement、未配置 charge policy 时的 empty ledger、客户控制台和内部管理后台 read API 可见性，以及 worker-engine wrapper。

CI 的 smoke job 在每个 PR 和 main push 上运行同一脚本；smoke 只做链路验证，静态检查由 `npm run check` 单独承担。PR 触碰契约或代码而未同步映射文档时，CI 输出 warn-only 同步提醒（`scripts/check-sync-obligations.mjs`，不阻塞合并）。

各能力的实现状态见 [current-state.md](../current-state.md)。

## 本地测试数据

本地环境构成和脚本语义见 [local-dev.md](./local-dev.md)。测试证据口径上的两条约定：`./scripts/smoke` 运行前后会 reset，不留 demo 数据；持久 demo 数据由 `npm run dev:seed` 生成：任务经真实 API 创建，文本/DOCX/PPTX 任务完成，PDF 任务进入 `unsupported`，failed/expired 终态和日期铺散由 dev-only psql 补齐。

## PR 证据

PR 按风险提供证据。单写者、客户控制台和内部管理后台通过 `apps/api`、原始数据不新增持久化等边界要求见 [invariants.md](../architecture/invariants.md)；最低证据如下：

| 改动类型 | 最低证据 |
|---|---|
| 文档或骨架 | `npm run check`；必要时附路径/链接检查。 |
| OpenAPI 或 internal schema | `npm run check`；说明下游 API、worker、engine、adapters 或测试同步情况。 |
| Redact API / worker / engine | `npm run check` 和 `./scripts/smoke`；行为变更附测试样本或集成测试。 |
| 账本、扣费、认证、API Key | 自动化测试或有记录的手动验证；说明幂等、安全和审计影响。 |
| Dify adapter | mocked ModeIO API 测试优先；真实 Dify smoke 单独标记，不作为默认 CI 阻塞项。 |
| 客户控制台 / 内部管理后台 | UI smoke 或 API 响应展示壳层证据；写操作必须证明走 `apps/api`、账本和审计边界。 |
| 数据留存、日志、模型供应商 | 说明原始文件、原始提取文本、API Key、prompt 和模型响应没有被新增持久化。 |

## 测试样本原则

测试样本必须是人工构造、公开可用或已确认可用于测试的数据。不得提交真实客户文件、生产日志、真实 API Key、支付回调原文或模型供应商密钥。

已提交的 Redact 文档 fixture 位于 `../../test-assets/redact-documents/`，覆盖 `.txt`、Markdown、DOCX、带文字层 PDF 和 PPTX，每种格式包含英文/中文的 short、medium、long 三档业务文档；另有 DOCX/PPTX unsupported 样本覆盖批注、修订、嵌入对象和无法安全处理的图表结构。三档长度代表连续业务材料的深度；页数、幻灯片数、内容密度和章节连续性由 manifest 记录，用于验证不同文档规模下的抽取和回写。`manifest.json` 是 expected sensitive values、length targets、density expectations 和 unsupported asset reasons 的对照表，新增抽取或脱敏检查时优先读取该文件。

新增 Redact 测试样本时，优先覆盖已接入的输入类型；状态见 [current-state.md](../current-state.md)。

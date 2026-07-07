# 变更分流

本页维护仓库级变更归属、同步事实源和验证入口。具体源码文件、函数、类和局部实现路径由 `rg`、代码结构、类型引用、测试和目录级 `AGENTS.md` 定位。

## 范围边界

| 信息 | 入口 |
|---|---|
| 仓库级变更归属、同步事实源、验证入口 | 本页 |
| 当前运行状态和缺口 | [current-state.md](./current-state.md) |
| 文档目的、更新模式、追溯规则 | [documentation-model.md](./documentation-model.md) |
| 模块责任、调用方向、写入权 | [architecture/module-ownership.md](./architecture/module-ownership.md) |
| 硬规则和禁止方向 | [architecture/invariants.md](./architecture/invariants.md) |
| 领域术语定义 | [glossary.md](./glossary.md) |
| Public / internal API 字段 | `../packages/contracts/`、`contracts/` |
| 一次性上手快照 | [start-here.md](./start-here.md) |

## 大目录分流

| 大目录 | 承载内容 | 二级入口 | 主要事实源 |
|---|---|---|---|
| `apps/` | API runtime、客户控制台、内部管理后台 | [apps/AGENTS.md](../apps/AGENTS.md) | `contracts/`、`product/`、`designs/` |
| `adapters/` | 外部渠道接入和输出包装 | [adapters/AGENTS.md](../adapters/AGENTS.md) | [contracts/adapter-contract.md](./contracts/adapter-contract.md)、[contracts/redact-api.md](./contracts/redact-api.md) |
| `workers/` | 异步 job 处理、worker 状态写回 | [workers/AGENTS.md](../workers/AGENTS.md) | `../packages/contracts/schemas/internal/`、[designs/api-gateway-job-flow.md](./designs/api-gateway-job-flow.md) |
| `engines/` | Redaction engine 边界、文档处理和输出规则 | [engines/AGENTS.md](../engines/AGENTS.md) | `../packages/contracts/schemas/internal/`、[designs/redact-document-pipeline.md](./designs/redact-document-pipeline.md)、`security-compliance/` |
| `packages/` | Public OpenAPI、internal OpenAPI、内部 JSON Schema | [packages/AGENTS.md](../packages/AGENTS.md) | `../packages/contracts/`、[contracts/api-overview.md](./contracts/api-overview.md) |
| `scripts/` | 本地开发、reset、seed、smoke、检查和生成脚本 | [scripts/AGENTS.md](../scripts/AGENTS.md) | [delivery/local-dev.md](./delivery/local-dev.md)、[delivery/testing-strategy.md](./delivery/testing-strategy.md)、[current-state.md](./current-state.md) |
| `.github/` | CI、PR 与 issue 模板 | [.github/AGENTS.md](../.github/AGENTS.md) | [delivery/team-workflow.md](./delivery/team-workflow.md)、[delivery/testing-strategy.md](./delivery/testing-strategy.md) |
| `docs/` | 产品、架构、契约、设计、安全、交付和记录 | [docs/AGENTS.md](./AGENTS.md)、[records/AGENTS.md](./records/AGENTS.md) | [documentation-model.md](./documentation-model.md)、本页 |

## 变更归属

本表是变更同步的唯一矩阵。[documentation-model.md](./documentation-model.md) 维护更新模式、文件归类和追溯规则；[delivery/team-workflow.md](./delivery/team-workflow.md) 维护模块声明、负责人口径和评审要求；PR 模板引用本表作为执行入口。

| 变更类型 | 归属目录 | 同步事实源 | 验证入口 |
|---|---|---|---|
| Public API 字段、状态、错误、认证语义、幂等、响应 projection | `apps/`、`packages/` | `../packages/contracts/openapi.yaml`、[contracts/redact-api.md](./contracts/redact-api.md)，契约范围变化时同步 [contracts/api-overview.md](./contracts/api-overview.md) | `npm run lint:openapi`、`npm run typecheck`、`./scripts/smoke` |
| 内置脱敏类别集合 | `packages/`、`apps/`、`engines/`、`docs/` | `../packages/contracts/openapi.yaml`、`../packages/contracts/schemas/internal/` 全部五个 schema、[contracts/redact-api.md](./contracts/redact-api.md)、[product/redact.md](./product/redact.md)、[designs/redact-document-pipeline.md](./designs/redact-document-pipeline.md)，并在 [records/decision-log.md](./records/decision-log.md) 追加取代 D009 的新条目 | `npm run check:schemas`、`npm run lint:openapi`、`npm run test:python`、`./scripts/smoke` |
| 认证机制、API Key 生成校验、session 守卫边界 | `apps/` | [designs/auth-api-key.md](./designs/auth-api-key.md)，硬边界变化时同步 [architecture/invariants.md](./architecture/invariants.md) | `npm run typecheck`、`./scripts/smoke` |
| Console/Admin internal API 字段、过滤参数、响应 projection | `apps/`、`packages/` | `../packages/contracts/openapi.internal.yaml`、[contracts/console-api.md](./contracts/console-api.md) | `npm run lint:openapi`、`npm run web:build` |
| Web 页面、导航、展示逻辑、API client | `apps/` | [product/console.md](./product/console.md)、[product/admin-console.md](./product/admin-console.md)、[product/web-design.md](./product/web-design.md)，API 变化时同步 internal OpenAPI | `npm run web:build` |
| Adapter 渠道格式、鉴权透传、轮询、下载包装 | `adapters/` | [contracts/adapter-contract.md](./contracts/adapter-contract.md)、[contracts/redact-api.md](./contracts/redact-api.md)、[README.md](../adapters/dify-redact/README.md)，外部平台来源变化时同步 [records/source-index.md](./records/source-index.md) | `npm run check:python`、adapter mock 检查 |
| Worker / Engine 接缝、claim/result、处理结果、warning/error | `workers/`、`engines/`、`packages/` | `../packages/contracts/schemas/internal/`、[designs/api-gateway-job-flow.md](./designs/api-gateway-job-flow.md)、[designs/redact-document-pipeline.md](./designs/redact-document-pipeline.md)，输出安全底线变化时同步 [security-compliance/redaction-output-rules.md](./security-compliance/redaction-output-rules.md) | `npm run check:schemas`、`npm run check:python`、`./scripts/smoke` |
| 数据库表、索引、约束、migration、写入权 | `apps/` | [designs/data-model.md](./designs/data-model.md)，运行状态变化时同步 [current-state.md](./current-state.md) | `npm run db:migrate`、`npm run check` |
| 用量、额度、ledger、结算幂等 | `apps/`、`packages/` | [designs/billing-credit-ledger.md](./designs/billing-credit-ledger.md)，projection 变化时同步 internal OpenAPI | `npm run typecheck`、`./scripts/smoke` |
| 环境变量、密钥契约、配置加载 | `apps/`、`workers/`、`scripts/` | [designs/env-config.md](./designs/env-config.md)、`.env.example` | `./scripts/dev`、`./scripts/smoke` |
| 本地脚本、Docker、本地数据生命周期、CI、PR 模板、协作流程 | `scripts/`、`.github/`、`docs/` | [delivery/local-dev.md](./delivery/local-dev.md)、[delivery/testing-strategy.md](./delivery/testing-strategy.md)、[delivery/team-workflow.md](./delivery/team-workflow.md)，运行状态变化时同步 [current-state.md](./current-state.md) | 目标脚本、`npm run check` |
| 运行时能力、脚本、页面、adapter、worker、engine 状态或缺口 | 对应模块目录 | [current-state.md](./current-state.md) | `./scripts/smoke` 或目标验证命令 |
| 产品范围、用户可见能力 | `docs/` | `product/`，新文档用 [product/_template.md](./product/_template.md) | `npm run check:docs` |
| 跨模块调用方向、写入权、部署边界、硬规则 | `docs/` | `architecture/`，必要时追加 decision record | `npm run check:docs` |
| 跨模块实现方案形成或调整 | `docs/` | `designs/`，新文档用 [designs/_template.md](./designs/_template.md) | `npm run check:docs` |
| 难以逆转的产品、架构或契约决定 | `docs/` | [records/decision-log.md](./records/decision-log.md)，必要时补 `records/decision-notes/` | `npm run check:docs` |
| 外部来源影响产品、接口、部署或合规判断 | `docs/` | [records/source-index.md](./records/source-index.md)，必要时补对应 decision note | `npm run check:docs` |
| 文档目的、文档移动、事实源、追加记录 | `docs/` | [documentation-model.md](./documentation-model.md)、本页、必要时目录内 `AGENTS.md` | `npm run check:unfinished`、`npm run check:docs` |

## 判断规则

- 字段、枚举、错误形状和大小限制以 machine contract 为事实源。
- 当前运行状态写入 [current-state.md](./current-state.md)，并能指向代码或验证命令。
- 模块边界由调用方向、数据写入权和 contract 决定。
- 目录级 `AGENTS.md` 承载局部规则和二级入口。
- 代码级定位交给搜索、类型、测试和引用追踪。

## 验证入口

| 范围 | 验证 |
|---|---|
| 全局收尾 | `npm run check`、`git diff --check` |
| 文档语料库（链接、注册、路径、决策编号、状态表、禁语） | `npm run check:docs` |
| 架构边界（单写者、web 依赖方向） | `npm run check:boundaries` |
| Public/internal OpenAPI | `npm run lint:openapi` |
| Internal JSON Schema | `npm run check:schemas` |
| TypeScript/API | `npm run typecheck` |
| Web | `npm run web:build` |
| Python worker/engine/adapter | `npm run check:python` |
| Redaction 主链路 | `./scripts/smoke` |
| 本地 schema 重建 | `npm run dev:reset` |

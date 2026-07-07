# API 总览

`packages/contracts/openapi.yaml` 是 public API 的机器事实源。`packages/contracts/openapi.internal.yaml` 是客户控制台和内部管理后台 internal HTTP API 的机器事实源。`apps/api` 使用 Hono 实现这些 contract；本页维护契约范围和维护规则，字段表由 OpenAPI 文件维护。

Public OpenAPI 锁定外部可见、跨模块共享的接口契约。内部实现、供应商适配、数据库表、worker queue payload 和 adapter 渠道表现层不写入 public OpenAPI。

## 认证

外部集成渠道使用 ModeIO API Key 调用 API：

```http
Authorization: Bearer <modeio_api_key>
```

API Key 属于账户，内部由租户模型支撑。

## 接口文件

- [redact-api.md](./redact-api.md)：Redact 脱敏任务创建、状态查询和下载。
- [console-api.md](./console-api.md)：客户控制台和内部管理后台内部 API 的契约说明。
- [adapter-contract.md](./adapter-contract.md)：所有 adapters 的接入规则和禁止穿透方向。

## 版本策略

公开 API 使用路径版本，例如 `/v1/redactions`。

`/v1` 是 API family，不代表已经正式 GA。内部开发和 beta 期间可以调整接口；进入外部 beta 后，破坏性变更需要按兼容策略处理。`openapi.yaml` 的 `info.version` 记录 contract 文件版本，可以从 `0.1.0` 起步。

## 字段命名

公开 API JSON 字段使用 `snake_case`，例如 `job_id`、`request_id`、`content_type` 和 `retry_after_seconds`。

TypeScript 或前端内部代码如需使用 `camelCase`，只能在 API 边界转换。OpenAPI、adapters、worker、日志和测试不得混用 `snake_case` 与 `camelCase`。

## Public OpenAPI 范围

Public OpenAPI 锁定外部可见、跨模块共享的契约：Bearer API Key 认证、Redaction job 创建/查询/下载、policy summary 和统一错误形状。

字段、枚举、错误形状、大小限制和状态规则以 `../../packages/contracts/openapi.yaml` 为准；当前范围决定见 [decision-log.md](../records/decision-log.md)。

## 用量和账本

用量和额度账本是平台内部事实，不进入 public OpenAPI。客户控制台和内部管理后台通过 internal OpenAPI 里的 `/console/*` 和 `/admin/*` projection 展示相关数据。

- `UsageRecord` 记录可计量操作事实；余额变化由 `CreditLedgerEntry` 记录。
- `CreditLedgerEntry` 记录余额变化，是用户可见余额的事实来源。
- 两者写入归 `apps/api`；worker 不直接写用量或账本。
- Redact job response 不返回扣费摘要；客户控制台和内部管理后台从用量和账本展示。
- 客户控制台和内部管理后台页面使用 `openapi.internal.yaml` 的 internal API contract，不直接消费数据库表。

写入、扣费、支付入账和手动发放机制见 [billing-credit-ledger.md](../designs/billing-credit-ledger.md)。

## 错误形状

统一使用 Problem Details-compatible 错误形状。Adapters 和前端主要依赖 `code`、`request_id` 和 `retryable`，不要解析 `detail` 文案。字段形状和示例以 `../../packages/contracts/openapi.yaml` 为准。

## 契约来源

`packages/contracts` 是 OpenAPI 和 JSON Schema 的事实来源。Adapters、API、后台任务和测试使用同一个接口契约包。

Public API 以 contract-first 为准。接口先进入 `openapi.yaml`，再由 API、adapters、worker 和测试实现或消费。没有稳定语义的字段不提前写成 public API。

契约是可执行物：`apps/api` 启动时把 `openapi.yaml` 的 create 请求 schema 编译进 ajv，作为请求校验的第一道闸；`npm run lint:openapi` 校验文件里的 examples 与 schema 一致。契约与实现的漂移在启动和检查阶段暴露。

Public API 当前使用单文件 `packages/contracts/openapi.yaml`。Internal Console/Admin API 当前使用 `packages/contracts/openapi.internal.yaml`。第二个 capability 进入时，把共享形状抽成独立的 JSON Schema 文件并改用 `$ref` 引用。

## 事实归属

契约事实按以下归属维护：

| 内容 | 事实来源 |
|---|---|
| 外部 API 字段、枚举、错误形状、大小限制、状态规则 | `../../packages/contracts/openapi.yaml` |
| Redact API 的契约说明和使用语义 | [redact-api.md](./redact-api.md) |
| 客户控制台和内部管理后台内部 API、分页、过滤和页面响应模型 | `../../packages/contracts/openapi.internal.yaml`、[console-api.md](./console-api.md) |
| API、worker 和 engine 的内部共享形状 | `../../packages/contracts/schemas/internal/` |
| Adapter 接入规则和禁止方向 | [adapter-contract.md](./adapter-contract.md) |
| 用量、额度账本、支付入账和手动发放机制 | [billing-credit-ledger.md](../designs/billing-credit-ledger.md) |
| 取舍理由和历史记录 | `../records/decision-notes/` |

其他文档按层次引用，不重复写规范值：

- decision note 写决定和理由，链接契约，不抄字段规则；
- 设计文档写流程和内部机制，引用契约取具体形状；
- 产品文档写面向用户的范围，不写 HTTP 状态码或错误 JSON；
- 交付清单和测试用例校验契约，可以点名规则。

## 内部契约

`openapi.yaml` 锁对外 API。`openapi.internal.yaml` 锁 `apps/web` 调用 `apps/api` 的 `/console/*` 和 `/admin/*` internal API。`apps/api`、`workers/redact` 和 `engines/redact` 之间共享的内部形状放在 `packages/contracts/schemas/internal/`，作为 TypeScript 和 Python 的共同事实源，避免跨语言漂移。它们与对外 OpenAPI 分开维护，详见 [0004-worker-data-boundary.md](../records/decision-notes/0004-worker-data-boundary.md)。

内部 schema 文件清单和用途见 [README.md](../../packages/contracts/schemas/internal/README.md)。

# 模块归属

本页定义链路责任、模块接口和禁止调用方向。

模块归属以责任、写入权和调用方向为准；目录提供代码入口。跨模块硬规则见 [invariants.md](./invariants.md)，实现状态见 [../current-state.md](../current-state.md)。

## 模块边界图

本图说明模块责任和跨模块连接点：接口语义归属、调用方限制和契约约束。部署单元见 [deployment-and-providers.md](./deployment-and-providers.md)。

```mermaid
flowchart LR
  direct["直接 API 客户<br/>客户代码 / SDK"]
  channels["渠道平台<br/>Dify / 扣子 / MCP / skills"]
  users["客户和 ModeIO 运营人员"]

  subgraph entry["入口界面"]
    adapters["adapters/dify-redact<br/>API 外侧 adapter<br/>调用公开 API"]
    web["apps/web<br/>客户控制台 / 内部管理后台<br/>当前是 API 响应展示壳层"]
  end

  subgraph api["apps/api：API Gateway + 平台核心"]
    v1["公开 Redaction Job API<br/>/v1/redactions*<br/>create 必带幂等键"]
    internal["控制台 / 管理后台内部 API<br/>/console/* 和 /admin/*"]
    auth["认证边界<br/>/v1 用 API Key<br/>控制台和管理后台用 session"]
    job["Job / policy / idempotency<br/>create、read、download"]
    settlement["结算写入<br/>当前写 UsageRecord<br/>charge policy 后写 CreditLedgerEntry"]
  end

  subgraph processing["Redact 处理模块"]
    worker["workers/redact<br/>领取 job、读 input、写 output、更新终态"]
    engine["engines/redact<br/>内部 engine 边界<br/>当前 pass-through"]
    provider["模型供应商 wrapper<br/>未来 / 可选"]
  end

  subgraph data["数据和存储"]
    pg["Postgres / TencentDB<br/>tenant、account、api_key、redaction_job、idempotency、usage、ledger"]
    obj["对象存储 / MinIO / COS<br/>临时 input bytes<br/>临时 output bytes"]
    audit["审计责任<br/>request_id、metadata、policy snapshot<br/>当前没有独立 audit_log 表"]
  end

  contracts["packages/contracts<br/>公开 OpenAPI<br/>internal OpenAPI<br/>内部 JSON schemas"]
  shared["scripts / CI / docs<br/>本地编排、检查和协作"]
  forbidden["禁止穿透<br/>adapter/web 不访问 DB、storage、worker 或 engine<br/>worker 不写 usage/ledger<br/>engine 不处理认证、计费、API Key 或页面"]

  direct --> v1
  channels --> adapters --> v1
  users --> web --> internal

  v1 --> auth
  internal --> auth
  auth --> job
  job --> pg
  job --> obj
  job --> audit
  job --> settlement --> pg

  worker --> pg
  worker --> obj
  worker --> engine
  engine -. 目标挂点，经 ModeIO wrapper .-> provider

  contracts -. 约束公开 API .-> v1
  contracts -. 约束 adapter 契约 .-> adapters
  contracts -. 约束 work item / result / settlement .-> worker
  contracts -. 约束 engine request / result .-> engine
  contracts -. 约束 internal API projection .-> web
  shared -. 支撑 .-> v1
  shared -. 支撑 .-> worker
```

![](../assets/module-ownership-boundary.svg)

## 模块划分口径

模块归属由责任、写入权、状态归属和调用方向决定；目录提供代码位置。

| 角色 | 代码入口 | 责任划分 | 边界约束 | 事实源 |
|---|---|---|---|---|
| 接入翻译层 | `adapters/dify-redact`，未来的 Coze / MCP / SDK adapters | 把外部平台的输入翻译成 ModeIO Redaction API 的 create、poll、download。 | 不读数据库，不碰对象存储，不调用 engine，不决定 policy 或计费。 | [adapter-contract.md](../contracts/adapter-contract.md)、[README.md](../../adapters/dify-redact/README.md)、[invariants.md](./invariants.md) |
| Redaction API | `apps/api` 的 `/v1/redactions*` | 认证 API Key，校验请求，检查 `Idempotency-Key`，解析 policy，创建 job，返回 public response。 | 不在请求线程里处理文件内容，不直接跑模型。 | [redact-api.md](../contracts/redact-api.md)、`../../packages/contracts/openapi.yaml` |
| 平台核心 | `apps/api` 内部 + `packages/contracts` | 维护 account、API Key、job、幂等、usage、ledger 和跨模块 contract。 | 内部字段不暴露给 adapter 或客户；usage 和 ledger 写入归这里。 | [auth-api-key.md](../designs/auth-api-key.md)、[data-model.md](../designs/data-model.md)、[billing-credit-ledger.md](../designs/billing-credit-ledger.md)、[api-overview.md](../contracts/api-overview.md) |
| 异步处理层 | `workers/redact` | 从数据库领取 job，读输入文件，调用 engine，写输出文件和 job 终态。 | 不写 usage，不写 ledger，不处理认证和计费。 | [api-gateway-job-flow.md](../designs/api-gateway-job-flow.md)、`../../packages/contracts/schemas/internal/redaction-job-work-item.schema.json` |
| 脱敏执行层 | `engines/redact` | 执行脱敏逻辑，未来可以包模型、规则或其他 runtime。 | 不知道 API Key、租户、账本或控制台。 | `../../packages/contracts/schemas/internal/redaction-engine-request.schema.json`、`../../packages/contracts/schemas/internal/redaction-engine-result.schema.json` |
| 人机界面 | `apps/web` + `/console/*`、`/admin/*` | 给客户和 ModeIO 运营人员查看 job、usage、ledger、API Key 等投影。 | 不直连数据库，不绕过 `apps/api`。 | `../../packages/contracts/openapi.internal.yaml`、[console-api.md](../contracts/console-api.md) |
| 协作支撑 | `scripts/`、`.github/`、`docs/` | 本地启动、检查、CI、文档和团队协作。 | 在线上 runtime 外侧。 | [team-workflow.md](../delivery/team-workflow.md)、[testing-strategy.md](../delivery/testing-strategy.md) |

## 接口深度原则

模块接口锁定跨模块交接所需的形状、单写者规则、消费者依赖和禁止穿透方向。目录内部函数、暂未实现的策略、UI 细节和供应商实现不升级成 contract。

现阶段三类接口事实源足够：

- Public OpenAPI：外部集成可见的字段、枚举、错误形状和状态规则。
- Internal OpenAPI：`apps/web` 消费的客户控制台和内部管理后台 HTTP response projection。
- Internal JSON Schema：`apps/api`、`workers/redact`、`engines/redact` 和结算步骤之间的跨语言或跨目录交接形状。
- Adapter contract：外部渠道 adapter 的调用方向、幂等规则和禁止穿透方向。

模块可以在自己的实现内部自由调整；一旦调用方需要知道字段、顺序、单写者或失败语义，就把它放到上面的事实源或对应设计文档。

## 模块连接点

| 连接 | 交接内容 | 事实来源 | 开发含义 |
|---|---|---|---|
| `adapters/* -> apps/api` | Redaction 创建、查询、下载 API。 | [adapter-contract.md](../contracts/adapter-contract.md)、`../../packages/contracts/openapi.yaml`、[redact-api.md](../contracts/redact-api.md) | Adapter 按契约实现；字段、状态和错误形状不在 adapter 内私改。 |
| `apps/api -> workers/redact` | worker 读取和处理 Redact job 时需要的 job 行子集。 | `../../packages/contracts/schemas/internal/redaction-job-work-item.schema.json`、[api-gateway-job-flow.md](../designs/api-gateway-job-flow.md) | Internal schema 是跨 TypeScript / Python 的共享形状。 |
| `workers/redact -> apps/api` | worker 写回 job 终态、输出元数据、错误和警告。 | `../../packages/contracts/schemas/internal/redaction-worker-result.schema.json`、[api-gateway-job-flow.md](../designs/api-gateway-job-flow.md) | worker 写入范围是 job 终态和输出元数据；外部状态含义以 OpenAPI 为准。 |
| `workers/redact -> engines/redact` | engine request metadata、policy、处理状态、输出 metadata、warning、error 和 provider trace。 | `../../packages/contracts/schemas/internal/redaction-engine-request.schema.json`、`../../packages/contracts/schemas/internal/redaction-engine-result.schema.json` | 原始 bytes 通过 Python in-process 参数传递；engine 不知道 API Key、账本或控制台。 |
| `apps/api settlement` | 终态 job 的用量和账本写入。 | `../../packages/contracts/schemas/internal/usage-settlement-input.schema.json`、[billing-credit-ledger.md](../designs/billing-credit-ledger.md) | `UsageRecord` 和 `CreditLedgerEntry` 由 `apps/api` 写入。 |
| `apps/web -> apps/api` | 客户控制台和内部管理后台内部 API、session 传递和权限守卫。 | `../../packages/contracts/openapi.internal.yaml`、[console-api.md](../contracts/console-api.md)、[auth-api-key.md](../designs/auth-api-key.md) | 前端依赖 internal API response，不依赖 Postgres 表。 |

## 目标挂点

| 挂点 | 当前状态 | 事实来源 |
|---|---|---|
| `engines/redact -> model providers` | 当前没有 provider runtime；真实脱敏接入时通过 ModeIO 管理的 provider adapter。 | [model-provider-policy.md](../security-compliance/model-provider-policy.md) |
| payment / manual grant / audit | 当前没有 route、DB 表或页面；保留产品目标和账本原则。 | [current-state.md](../current-state.md)、[billing-credit-ledger.md](../designs/billing-credit-ledger.md) |

## 目录内部的接缝

`apps/api` 同时承载 Redact 端点、Platform Core、客户控制台 / 内部管理后台 API。归属按接口契约分界，不按目录分界。

| 同在 `apps/api` 的接缝 | 归属 | 边界 |
|---|---|---|
| Redaction 端点（`/v1/redactions*`） | Redaction Capability API + Platform Core | 端点行为看 Redaction contract；job model 和共享 schema 由 Platform Core steward。 |
| 认证与 API Key | Platform Core + 客户控制台 / 内部管理后台 | 机制属 Platform Core；UI 属 客户控制台 / 内部管理后台。 |
| 计费 | Platform Core + 客户控制台 / 内部管理后台 | 写入归 Platform Core；展示在客户控制台 / 内部管理后台。 |
| 客户控制台和内部管理后台内部 API | 客户控制台 / 内部管理后台 + Platform Core | 前端依赖 `../../packages/contracts/openapi.internal.yaml` 和 [console-api.md](../contracts/console-api.md)。 |

依赖方向与禁止方向见 [invariants.md](./invariants.md)。

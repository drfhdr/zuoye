# 开始入口

> ModeIO API Platform 是一个私有 API 平台。当前实现范围是 Redaction 能力。
> 用户端通过插件或 API 把文本、Markdown、DOCX、PDF、PPTX 提交给 ModeIO。
> ModeIO 创建异步 Redaction job，由 worker 处理后返回下载，并记录认证、用量和额度事实。
> Dify、扣子、MCP、skills、SDK 以及客户自研代码通过对应 adapters 接入平台。
> Adapters 负责把外部渠道的输入翻译成 ModeIO API 请求。脱敏策略、计费、引擎和存储逻辑归 ModeIO API Platform。

## 系统架构图

```mermaid
flowchart TB
  subgraph outside["平台外部"]
    direct["直接 API 客户<br/>客户代码 / SDK"]
    channel["渠道平台<br/>Dify / 扣子 / MCP / skills"]
    customer["客户用户"]
    staff["ModeIO 运营人员"]
  end

  subgraph adapterLayer["API 外侧 Adapter 层"]
    dify["Dify Redact adapter<br/>当前骨架"]
    future["未来 adapter<br/>扣子 / MCP / SDK / skill"]
  end

  subgraph platform["ModeIO API Platform 运行时"]
    web["apps/web<br/>客户控制台 / 内部管理后台"]
    api["apps/api<br/>统一 API 入口"]
    publicApi["公开 Redaction Job API<br/>/v1/redactions<br/>API Key 认证"]
    consoleApi["控制台 / 管理后台 API<br/>/console/* /admin/*<br/>Session 认证<br/>internal OpenAPI"]
    core["平台核心<br/>认证、job、policy、usage、ledger、审计元数据"]
    worker["workers/redact<br/>异步领取 Redaction job"]
    engine["engines/redact<br/>内部脱敏 engine/runtime"]
  end

  subgraph infra["基础设施和外部供应商"]
    pg["Postgres / TencentDB<br/>account、API Key、job、usage、ledger、审计元数据"]
    storage["对象存储<br/>MinIO / COS<br/>临时输入和输出文件"]
    model["模型或规则 runtime<br/>由 ModeIO 内部选择<br/>当前未接真实脱敏"]
    payment["支付供应商<br/>微信支付 / 支付宝<br/>目标挂点"]
    email["邮件服务<br/>目标挂点"]
    logs["日志和监控<br/>CLS"]
  end

  direct --> publicApi
  channel --> dify
  channel -. 未来渠道 .-> future
  dify --> publicApi
  future --> publicApi
  customer --> web
  staff --> web
  web --> consoleApi

  publicApi --> api
  consoleApi --> api
  api --> core
  core --> pg
  core --> storage
  core -. 支付和入账目标 .-> payment
  core -. 通知目标 .-> email
  core --> logs

  worker --> pg
  worker --> storage
  worker --> engine
  engine -. 目标挂点，经 ModeIO wrapper .-> model
  worker --> logs
```

![](./assets/redact-system-architecture.svg)

完整说明见 [architecture/system-overview.md](./architecture/system-overview.md)。

图中关键链路：

- 外部调用方和所有 adapters 的入口是公开 Redaction Job API。
- 客户控制台和内部管理后台的入口是 `apps/api` 的 `/console/*` 和 `/admin/*` 内部接口。
- 文档处理不挂在 API 请求线程里；worker 通过 Postgres job 和对象存储异步交接。
- 模型、支付、邮件和完整审计能力按目标边界画出；当前落地状态以 [current-state.md](./current-state.md) 为准。

## 主链路

```mermaid
sequenceDiagram
  autonumber
  actor Caller as 直接 API 客户或 adapter
  participant API as apps/api<br/>公开 Redaction API
  participant PG as Postgres<br/>job / idempotency / usage / ledger
  participant Store as 对象存储<br/>临时输入和输出
  participant Worker as workers/redact
  participant Engine as engines/redact
  participant Console as 客户控制台 / 内部管理后台<br/>apps/web via /console/* /admin/*

  Caller->>API: POST /v1/redactions<br/>API Key + 必带 Idempotency-Key
  API->>API: 创建 request_id<br/>认证 API Key<br/>解析 canonical envelope<br/>校验 input / policy / metadata / size
  API->>API: 解析 effective policy<br/>request-v1 或 modeio-default-pii-v1

  API->>PG: 查询 account + api_key + method + path + key
  alt 同 key + 同 request fingerprint
    PG-->>API: 返回已创建 job
    API-->>Caller: 202 Accepted<br/>同一个 job_id + 公开 policy summary
  else 同 key + 不同 request fingerprint
    PG-->>API: 幂等冲突
    API-->>Caller: 409 IDEMPOTENCY_KEY_REUSED
  end

  API->>Store: 写入 input object<br/>redactions/{tenant_id}/{job_id}/input
  API->>PG: transaction: insert queued job<br/>写入 idempotency record
  API-->>Caller: 202 Accepted<br/>job_id + retry_after_seconds + policy summary

  loop worker 异步轮询
    Worker->>PG: 领取 queued 或 lock 过期的 job
    PG-->>Worker: internal work item<br/>包含 object key 和完整 effective policy
  end

  Worker->>Store: 读取临时输入
  Worker->>Engine: RedactionEngineRequest metadata + input bytes
  Note over Engine: 当前 runtime 是 pass-through；真实 mask、模型识别和输出验证是目标状态。
  Engine-->>Worker: RedactionEngineResult<br/>status、output metadata、warning、error、provider trace

  alt completed
    Worker->>Store: 写入 output object<br/>redactions/{tenant_id}/{job_id}/output
    Worker->>PG: 标记 completed<br/>输出元数据、命中类别、warning
  else unsupported / failed
    Worker->>PG: 标记 unsupported 或 failed<br/>Problem-shaped error metadata
  end

  loop caller 轮询
    Caller->>API: GET /v1/redactions/{job_id}
    API->>PG: 按 tenant 读取 job
    opt 终态 job
      API->>PG: 幂等写入 UsageRecord
      opt completed 且 charge policy 已配置
        API->>PG: 写入 CreditLedgerEntry<br/>并更新余额快照
      end
    end
    API-->>Caller: 公开 RedactionJob<br/>不含 object key、custom_terms 或额度字段
  end

  alt completed 且 output 未过期
    Caller->>API: GET /v1/redactions/{job_id}/download<br/>Bearer API Key 或签名 token
    API->>PG: 读取 job 并触发即时结算
    API->>Store: 按内部 key 读取 output object
    API-->>Caller: 脱敏输出文件
  else terminal error
    API-->>Caller: 结构化状态或 Problem
  end

  loop API 维护循环
    API->>PG: 结算未结算终态 job<br/>completed 过期转 expired<br/>毒 job 判定和幂等记录清理
  end

  Note over Console,API: 控制台和内部管理后台承载管理和展示，不参与 Redaction 数据平面。
  Console->>API: GET /console/* 或 /admin/*
  API->>PG: 纯读 job / usage / ledger projection
  API-->>Console: internal projection<br/>隐藏 object key、key hash、原始输入和原始提取文本
```

完整说明见 [designs/api-gateway-job-flow.md](./designs/api-gateway-job-flow.md)。

Redaction 工单链路：

```text
外部输入
  -> apps/api 创建 Redaction job
  -> workers/redact 领取 job
  -> engines/redact 处理内容
  -> worker 写输出和终态
  -> apps/api 提供查询、下载和用量记录
  -> apps/web 展示任务、用量和账本
```

## 模块划分

![](./assets/module-ownership-boundary.svg)

| 模块 | 角色 |
|---|---|
| `adapters/*` | 外部渠道翻译器。把 Dify、扣子、MCP、SDK 或客户代码的输入翻译成 ModeIO API 请求。 |
| `apps/api` | 工单中心。收请求、认证、幂等、解析 policy、创建 job、查询下载、写 usage/ledger。 |
| `workers/redact` | 后台处理者。从数据库领取 job，读输入文件，调用 engine，写输出和终态。 |
| `engines/redact` | 脱敏执行内核。未来接模型、规则或其他 runtime；当前是 pass-through。 |
| `apps/web` | 客户控制台和内部管理后台。通过 `/console/*`、`/admin/*` 读 `apps/api`。 |
| `packages/contracts` | 契约事实源。放 public OpenAPI、internal OpenAPI 和内部 JSON Schema。 |

更细的调用方向、写入权和 contract 归属见 [architecture/module-ownership.md](./architecture/module-ownership.md)。

## 开发任务入口

| 任务 | 代码入口 | 同步文件 |
|---|---|---|
| API 路由挂载 | `apps/api/src/index.ts` | `packages/contracts/openapi.yaml`、`packages/contracts/openapi.internal.yaml` |
| Redaction 创建、查询、下载 | `apps/api/src/redactions/service.ts` | `packages/contracts/openapi.yaml`、`docs/contracts/redact-api.md` |
| 创建请求解析、输入校验、策略解析 | `apps/api/src/redactions/create-input.ts`、`apps/api/src/redactions/policy.ts` | `packages/contracts/openapi.yaml`、`docs/contracts/redact-api.md` |
| 创建幂等 | `apps/api/src/redactions/idempotency.ts` | `packages/contracts/openapi.yaml`、`docs/contracts/redact-api.md` |
| worker 领取 job、调用 engine、写终态 | `workers/redact/main.py` | `packages/contracts/schemas/internal/`、`docs/designs/api-gateway-job-flow.md` |
| engine 契约和执行逻辑 | `engines/redact/contract.py`、`engines/redact/redact.py` | `packages/contracts/schemas/internal/`、`docs/current-state.md` |
| 客户控制台和内部管理后台接口 | `apps/api/src/console/routes.ts`、`apps/api/src/admin/routes.ts` | `packages/contracts/openapi.internal.yaml`、`docs/contracts/console-api.md` |
| web 页面和 API client | `apps/web/`、`apps/web/src/api-client/` | `packages/contracts/openapi.internal.yaml`、`docs/product/console.md`、`docs/product/admin-console.md` |
| adapter 接入 | `adapters/dify-redact` | `docs/contracts/adapter-contract.md`、`docs/contracts/redact-api.md` |
| 用量、账本、计费写入 | `apps/api/src/billing/` | `docs/designs/billing-credit-ledger.md`、`packages/contracts/schemas/internal/` |
| 模块边界和禁止方向 | `docs/architecture/` | `docs/architecture/invariants.md`、`docs/architecture/module-ownership.md` |

## 当前限制

- `engines/redact` 仍是 pass-through，没有真实脱敏、mask、模型调用或输出后验证。
- `adapters/dify-redact` 当前实现范围是 API helper；manifest、tool handler 和 package output 未落地。
- `apps/web` 当前形态是 API 响应展示壳层；完整产品界面未落地。
- 当前结算写入范围是 `UsageRecord`；charge policy 未配置，不写扣费 ledger。
- 支付、手动发放、审计日志没有 runtime、DB 表、route 或页面。

## 本地技术栈

| 层 | 本地实现 | 用途 |
|---|---|---|
| API | Node.js、Hono、Drizzle、Postgres client | 运行 `apps/api`，提供 `/v1/*`、`/console/*`、`/admin/*`。 |
| web | Next.js、React | 运行客户控制台和内部管理后台展示壳层。 |
| worker / engine | Python venv、psycopg、boto3、jsonschema | 运行 `workers/redact` 和 `engines/redact`。 |
| 数据库 | Docker Compose 里的 Postgres 16 | 保存 account、API Key、job、usage、ledger 和幂等记录。 |
| 对象存储 | Docker Compose 里的 MinIO | 模拟 S3-compatible storage，保存 Redaction 临时输入和输出。 |
| 配置 | `.env`，从 `.env.example` 生成 | 连接本地 Postgres、MinIO、API、web 和 dev API Key。 |

Docker 负责本地依赖服务：Postgres、MinIO 和 MinIO bucket 初始化。API、worker 和 web 以本机进程运行，便于热重载、调试和直接看日志。

## 本地运行

| 场景 | 命令 |
|---|---|
| 首次准备 | `./scripts/bootstrap` |
| 启动 Postgres、MinIO、API 和 worker | `./scripts/dev` |
| 启动 web | `npm run web:dev` |
| schema 变化后重建本地数据 | `npm run dev:reset` |
| 生成 demo 数据 | `npm run dev:seed` |
| 端到端验证 | `./scripts/smoke` |
| 提交前检查 | `npm run check` |

`./scripts/bootstrap` 会检查 Docker、npm 和 Python，创建 `.env`，安装 Node/Python 依赖，启动 Postgres 和 MinIO，初始化私有 bucket，重建本地 app schema，并跑 `npm run check`。

完整链路本地运行需要两个终端：

Terminal 1:

```bash
./scripts/dev
```

Terminal 2:

```bash
npm run web:dev
```

打开：

- `http://localhost:3000/console`
- `http://localhost:3000/admin`

## 本地数据

| 命令 | 数据语义 |
|---|---|
| `npm run db:migrate` | 维护基础开发数据：`tnt_dev`、`acct_dev`、`key_dev`。 |
| `npm run dev:reset` | 回到干净本地状态；schema 变化后使用。 |
| `npm run dev:seed` | 通过真实 API 生成 demo job。 |
| `./scripts/smoke` | 验证链路，前后 reset，不留作 demo 数据来源。 |

Postgres 数据保存在 `.docker-data/`，MinIO 数据在 Docker named volume，都会跨 `./scripts/dev` 重启保留。`npm run dev:reset` 会重建 `app` schema，并清空对象存储里的 `redactions/` 前缀。

## 相关文档

- 当前实现状态：[current-state.md](./current-state.md)
- 系统总览图：[architecture/system-overview.md](./architecture/system-overview.md)
- 模块边界：[architecture/module-ownership.md](./architecture/module-ownership.md)
- 硬规则：[architecture/invariants.md](./architecture/invariants.md)
- Redaction API：[contracts/redact-api.md](./contracts/redact-api.md)
- Adapter contract：[contracts/adapter-contract.md](./contracts/adapter-contract.md)
- 客户控制台和内部管理后台 API：[contracts/console-api.md](./contracts/console-api.md)

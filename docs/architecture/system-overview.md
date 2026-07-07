# 系统总览

ModeIO 有三个部署单元：web、API、Redact worker。引擎是 worker 加载的内部包；Dify、Coze、MCP、skills、SDK 和客户代码都是 API 外侧的 adapters。

## 系统上下文

本图说明系统上下文：平台外部调用方、平台 runtime、被读写的基础设施和目标供应商挂点。部署形态见 [deployment-and-providers.md](./deployment-and-providers.md)；模块责任边界见 [module-ownership.md](./module-ownership.md)；单个 Redaction job 时序见 [api-gateway-job-flow.md](../designs/api-gateway-job-flow.md)。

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

关键连接：

- 外部调用方和所有 adapters 的入口是公开 Redaction Job API。
- 客户控制台和内部管理后台的入口是 `apps/api` 的 `/console/*` 和 `/admin/*` 内部接口。
- 文档处理不挂在 API 请求线程里；worker 通过 Postgres job 和对象存储异步交接。
- 模型、支付、邮件和完整审计能力按目标边界画出；当前落地状态以 [../current-state.md](../current-state.md) 为准。

## 运行形态

| 单元 | 角色 |
|---|---|
| `apps/web` | 一个 Next.js app，`/console` 给客户，`/admin` 给 ModeIO operator。 |
| `apps/api` | Public API、客户控制台 API、内部管理后台 API、auth、account、job、download、usage 和 ledger writes。 |
| `workers/redact` | 领取 Redact job，读取临时输入，通过 engine request/result contract 调用 `engines/redact`，写输出并更新终态。 |
| `engines/redact` | 内部脱敏边界：提取、识别、mask、输出生成和输出验证；当前 pass-through。 |
| `adapters/dify-redact` | Dify 侧 adapter：create、poll、download 和 Dify 返回值；包形态仍是 Dify tool plugin。 |
| `packages/contracts` | Public OpenAPI、Console/Admin internal OpenAPI 和内部 JSON Schema。 |

## Redact 链路

```text
Direct API client 或 adapter 提交输入
  -> apps/api
  -> Postgres job + 临时对象存储
  -> workers/redact
  -> engines/redact（internal engine contract；当前 pass-through，目标是真实脱敏）
  -> 输出 + 短期下载
  -> 用量和计费记录
```

Redact job、worker、下载和结算挂载点见 [api-gateway-job-flow.md](../designs/api-gateway-job-flow.md)。Markdown、DOCX、PDF 和 PPTX 的文档处理和安全验证见 [redact-document-pipeline.md](../designs/redact-document-pipeline.md)。

计费写入由 `apps/api` 负责。当前 skeleton 的结算范围是 usage-only settlement；charge policy 未配置，因此不写扣费账本。账本、幂等、退款和手动发放机制见 [billing-credit-ledger.md](../designs/billing-credit-ledger.md)。

## 失败处理原则

- 安全验证失败、不支持结构、任务过期或 adapter 等待超时时，平台返回结构化状态或错误元数据。
- 系统不得把不安全或未完成的脱敏标记为成功。

## 部署形态

起步部署单元：

- `apps/web`：客户控制台和内部管理后台。
- `apps/api`：ModeIO API。
- `workers/redact`：独立 Redact worker 进程或容器。

`engines/redact` 的运行形态是 worker 加载的内部包；用户可见服务由 API 和 web 承载。Redact worker 通过 Postgres job table 领取任务，不把长时间文档处理挂在 API 请求线程里。

中国大陆初始部署的敏感文档处理链路部署在中国大陆云服务上。腾讯云初始方案和供应商边界见 [deployment-and-providers.md](./deployment-and-providers.md)。

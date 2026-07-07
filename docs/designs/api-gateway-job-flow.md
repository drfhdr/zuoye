# API 网关任务流程

Redact API、job、临时文件、worker、engine、下载和用量记录链路如下。外部 API 形状以 `../../packages/contracts/openapi.yaml` 为准；内部 API-worker 和 worker-engine 形状以 `../../packages/contracts/schemas/internal/` 为准。

## 范围

覆盖范围：

- `POST /v1/redactions`
- `GET /v1/redactions/{job_id}`
- `GET /v1/redactions/{job_id}/download`
- Redact job 状态流转
- API 和 worker 的职责边界
- 临时文件对象 key 规则
- 用量记录和额度账本写入点

外部边界：

- Adapter manifest、打包和渠道私有配置
- worker-engine 内部实现细节
- 数据库物理表结构和索引
- 模型供应商 request / response
- 额度换算公式

## 组件职责

| 组件 | 职责 |
|---|---|
| `adapters/dify-redact` | 调用 Redaction Job API，提交文件或文本，按 `retry_after_seconds` 轮询，下载完成文件，返回给 Dify。 |
| `apps/api` | 认证、账户和租户解析、输入校验、policy resolution、幂等创建、job 创建、状态查询、下载代理、审计元数据、usage/ledger 写入和维护循环（结算、过期转换、毒 job 判定、幂等记录清理）。create 阶段保留额度准入挂点；扣费策略配置前不做预留或扣费。 |
| `workers/redact` | 领取 job，读取临时输入，通过 Redaction engine request/result contract 调用 `engines/redact`，写入输出，更新 job 状态。用量记录和额度账本由 `apps/api` 写入。 |
| `engines/redact` | 当前是 pass-through runtime；真实文档解析、敏感内容识别、`mask` 脱敏、输出生成和输出后验证见 [redact-document-pipeline.md](./redact-document-pipeline.md)。 |
| 临时对象存储 | 保存原始输入和脱敏输出，按生命周期自动过期。 |
| Postgres | 保存账户、API Key、job、用量记录、额度账本和审计元数据。 |

## 主链路图

Redact 任务主链路如下。客户控制台和支付围绕这条链路读取或写入聚合数据。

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

## 创建任务

`POST /v1/redactions` 的内部处理顺序：

1. 创建 `request_id`。
2. 校验 `Authorization: Bearer <modeio_api_key>`。
3. 校验 `Idempotency-Key` 必填且长度合法。
4. 解析 `account_id`、`tenant_id` 和 `api_key_id`。
5. 按 content type 解析 canonical create envelope：JSON 文本输入，或 multipart `request` JSON + `file`。
6. 校验 `input`、`policy` 和 `metadata`；只接受 canonical JSON text 和 multipart `request` JSON + `file` 两种 create shape。
7. 解析 effective policy：request policy 或 ModeIO 默认策略，并保存完整快照。
8. 按 OpenAPI 契约检查请求大小。
9. 做输入类型初步判断，记录客户端提示和服务端识别结果。
10. 计算请求指纹，按 account、API Key、method、path 和 `Idempotency-Key` 查询幂等记录。
11. 保留额度或配额检查挂点；当前 skeleton 不在 create 阶段预留或扣费，public contract 也不把额度字段返回给客户端。
12. 生成 `job_id`。
13. 把输入写入临时对象存储。
14. 在同一事务中创建 queued job 和幂等记录。
15. 返回创建响应，包含 policy summary。

创建 job 前失败时不写入 job。HTTP status、错误码和响应形状以 [redact-api.md](../contracts/redact-api.md) 与 `../../packages/contracts/openapi.yaml` 为准。

创建 job 后失败时写入 job 状态和 `error` 字段，`GET /v1/redactions/{job_id}` 返回 HTTP `200` 和对应 job 状态。

## Job 记录

job 记录需要覆盖四类信息：

- 外部 job 响应字段，见 `../../packages/contracts/openapi.yaml#/components/schemas/RedactionJob`。
- worker 领取和处理所需字段，见 `../../packages/contracts/schemas/internal/redaction-job-work-item.schema.json`。
- worker 调用 engine 的 request / result，见 `../../packages/contracts/schemas/internal/redaction-engine-request.schema.json` 和 `../../packages/contracts/schemas/internal/redaction-engine-result.schema.json`。
- worker 写回终态和输出元数据，见 `../../packages/contracts/schemas/internal/redaction-worker-result.schema.json`。
- Drizzle 物理表字段、索引和迁移。

这里说明字段存在的原因和读写流程，不维护完整字段表。

## 临时文件 key

对象 key 不使用原始文件名，避免把客户文件名泄露到对象存储路径或日志。

推荐格式：

```text
redactions/{tenant_id}/{job_id}/input
redactions/{tenant_id}/{job_id}/output
```

文件名作为 job 元数据保存，用于生成 `output_file.filename`。下载时由 API 设置 `Content-Disposition`，同时提供 ASCII fallback `filename` 和 RFC 6266 / RFC 5987 `filename*=UTF-8''...`，支持中文和其他 Unicode 文件名。

原始输入和脱敏输出都必须设置生命周期：

- 原始输入的保留范围是处理和短时间重试。worker 写完终态后 best-effort 删除输入对象；对象存储生命周期规则提供硬删除兜底，目标为创建后 1 小时。
- 脱敏输出提供下载窗口；窗口规范值见 [redact-api.md](../contracts/redact-api.md)（外部语义归契约文档），具体值写入 `output_file.expires_at`。窗口后 `/download` 返回过期错误，平台不提供长期文件托管。

## Worker 领取

Postgres job table 是 Redact worker 队列。

worker 领取逻辑：

1. 查找 `queued` 的 job，或锁过期且未达 `MAX_ATTEMPTS` 上限的 `processing` job。
2. 在事务中把 job 更新为 `processing`，写入 `locked_by`、`lock_expires_at` 和 `attempt_count`。
3. 事务提交后处理文件。
4. worker 使用锁超时恢复被中断的处理。

同一个 job 任意时刻只能被一个 worker 处理。worker 崩溃后，锁过期的 `processing` job 由其他 worker 接管；锁过期且达到 `MAX_ATTEMPTS` 上限的毒 job 由 `apps/api` 维护循环标记为 `failed`，不再重试。

Worker 时序参数的语义如下；数值以 `workers/redact/main.py` 顶部常量为准，本页不复制数值：

| 参数 | 语义 |
|---|---|
| `LOCK_SECONDS` | 单次领取的锁时长；锁过期的 `processing` job 可被接管。 |
| `MAX_ATTEMPTS` | 领取次数上限；超限的锁过期 job 由维护循环判定为毒 job。 |
| `OUTPUT_TTL_SECONDS` | 输出下载窗口；外部语义见 [redact-api.md](../contracts/redact-api.md)。 |
| `REDACT_WORKER_POLL_SECONDS` | 空轮询间隔，环境变量，见 [env-config.md](env-config.md)。 |

## 状态流转

```text
queued
  -> processing
processing
  -> completed
  -> failed
  -> unsupported
completed
  -> expired
queued / processing
  -> failed
```

合法状态转换如下。状态枚举和各状态字段规则以 [openapi.yaml](../../packages/contracts/openapi.yaml) 为准。

`unsupported` 用于不支持或无法安全验证的输入，例如旧版 `.doc`、扫描版 PDF、纯图片 PDF、无文字层 PDF、DOCX 批注、DOCX 修订记录或不支持嵌入对象。

`failed` 用于处理错误、输出后验证发现泄漏，或锁过期且达到重试上限的毒 job（由维护循环判定）。

`completed -> expired` 由 `apps/api` 维护循环在 `output_file.expires_at` 过后执行；转换后 `GET` 返回 `expired`，`/download` 返回过期错误。

## Worker 处理流程

1. 下载 `input_object_key`。
2. 检查输入仍可读取，缺失则标记 `failed`。
3. 调用 `engines/redact`。
4. 引擎确认输入类型和结构。
5. 引擎生成脱敏输出。
6. 引擎做输出后验证。
7. 验证通过后，worker 写入 `output_object_key`。
8. worker 更新 job 为 `completed`，写入输出元数据、`detected_categories`、`redaction_count` 和 `warnings_json`。
9. worker 把 job 置为终态；结算由 `apps/api` 侧执行（见下文维护循环）。worker 不直接写用量记录或账本（计费写入规则见 [invariants.md](../architecture/invariants.md)）。
10. worker best-effort 删除输入对象；对象存储生命周期规则兜底。

输出后验证失败时不写入可下载输出，job 标记为 `failed`。

结构无法安全验证时，job 标记为 `unsupported`。

## 维护循环

`apps/api` 进程内的维护循环承载时间驱动的状态变化，间隔由 `MAINTENANCE_INTERVAL_SECONDS` 控制（见 [env-config.md](env-config.md)）。每轮按固定顺序执行：

1. 结算：按 `settled_at IS NULL` 领取终态 job（`FOR UPDATE SKIP LOCKED`，多实例安全），逐 job 在同一事务内写入用量、执行扣费判定并置 `settled_at`。
2. 过期转换：把 `output_file.expires_at` 已过的 `completed` job 置为 `expired`。
3. 毒 job 判定：把锁过期且达到 `MAX_ATTEMPTS` 上限的 `processing` job 标记为 `failed`。
4. 幂等清理：删除 `expires_at` 已过的幂等记录。

先结算后过期，保证 `completed` job 以 completed 状态入账。触发方式的取舍见 [0006-settlement-lifecycle.md](../records/decision-notes/0006-settlement-lifecycle.md)。

## 用量和账本

Redact job response 不返回额度字段。Clients 和 adapters 不依赖扣费细节。用量记录和额度账本的写入都由 `apps/api` 负责，worker 产出 job 终态；计费写入规则见 [invariants.md](../architecture/invariants.md)。

结算由维护循环驱动；单 job 的 `GET` 和 `download` 观察到未结算终态时执行同一个幂等结算函数，让轮询方看到的数据零延迟。两条路径都以 `settled_at` 收敛，重复执行无副作用。当前 charge policy 未配置，写入范围是 `UsageRecord`，不写 0-credit `CreditLedgerEntry`。

写入点：

| 时机 | 写入 |
|---|---|
| job 创建前 | 额度准入挂点；准入语义（结算永远成功、余额可负、准入在 create）见 [billing-credit-ledger.md](billing-credit-ledger.md)，gate 与扣费策略一起实现。 |
| job 创建成功 | 写入 job，不写 `CreditLedgerEntry`。 |
| 维护循环或单 job 读观察到未结算终态 job | 同一事务内幂等写入 `UsageRecord` 并置 `settled_at`；页数和字符数未知时为空。 |
| 计费策略返回余额变化时 | 写入 `CreditLedgerEntry`；`entry_type` 取值见 [billing-credit-ledger.md](billing-credit-ledger.md)。 |

额度换算属于计费策略函数，不散落在 API handler 或 worker 里。`completed` 的 Redact job 进入扣费候选；`failed`、`unsupported` 和 `expired` 写用量事实，不写 `usage_charge`。

## 轮询和下载

Client 或 adapter 按以下顺序处理：

1. 调用 `POST /v1/redactions`。
2. 使用响应中的 `retry_after_seconds` 等待。
3. 调用 `GET /v1/redactions/{job_id}`。
4. 若状态为 `queued` 或 `processing`，继续轮询。
5. 若状态为 `completed`，使用 `output_file.download_url` 或 `/download` 下载文件。
6. 若状态为 `failed`、`unsupported` 或 `expired`，返回结构化错误给调用方。

Adapter 等待窗口和默认轮询间隔以 [redact-api.md](../contracts/redact-api.md) 为准。Adapter 等待超时时，任务状态保持不变，返回包含 `job_id`、`request_id`、`status` 和 `retry_after_seconds` 的结构化状态，用户或工作流步骤仍可继续查询。

创建任务时，public API 要求客户端发送 `Idempotency-Key`，并在同一次逻辑 create 操作的网络重试中复用同一个 key。API 在幂等窗口内对同 key 同请求指纹返回同一个 `job_id`，对同 key 不同请求指纹返回冲突响应；幂等窗口、HTTP 状态和错误码见 [redact-api.md](../contracts/redact-api.md)。

Dify adapter 成功返回给 Dify 的主输出按工具区分：`redact_text` 返回脱敏 `text` 和 `json` 元数据；`redact_file` 返回脱敏后同格式 `files` 和 `json` 元数据，`download_url` 作为兜底下载链接和排查入口。

## 审计元数据

默认持久化：

- `request_id`
- `job_id`
- `account_id`
- `tenant_id`
- `api_key_id`
- `input_type`
- `input_size_bytes`
- 页数和提取字符数，可用时记录
- `detected_categories`
- `redaction_count`
- `warnings`
- job 状态和时间戳
- 供应商和模型调用审计字段，可用时记录

默认不持久化：

- 原始文件字节
- 原始提取文本
- 下载窗口之后的完整脱敏文件字节
- 可恢复映射表
- 原始 API Key

## 相关文档

- [redact-api.md](../contracts/redact-api.md)
- [billing-credit-ledger.md](./billing-credit-ledger.md)
- [system-overview.md](../architecture/system-overview.md)
- [data-handling.md](../security-compliance/data-handling.md)
- [redaction-output-rules.md](../security-compliance/redaction-output-rules.md)

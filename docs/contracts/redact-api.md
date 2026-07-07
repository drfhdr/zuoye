# Redaction API

Redaction Job API 的契约说明如下。字段、枚举、错误形状、大小限制和状态规则以 `../../packages/contracts/openapi.yaml` 为准。

`/v1/redactions` 是当前第一条 canonical capability API。直接 API 客户、Dify、Coze、MCP、skills、SDK 和客户代码 adapters 都使用同一个创建、查询和下载契约。API 承诺脱敏任务语义，不承诺 OpenAI-compatible 或同步 inference 语义；模型、runtime、供应商和文档处理策略都属于内部实现。

## 创建脱敏任务

Redaction create 支持两种 public request shape。

文本输入使用 JSON：

```http
POST /v1/redactions
Content-Type: application/json
Idempotency-Key: <client-generated-key>
```

```json
{
  "input": {
    "kind": "text",
    "text": "content to redact",
    "content_type": "text/plain"
  },
  "policy": {
    "enabled_categories": ["email", "phone", "id_number", "bank_card", "person_name", "address", "org"],
    "custom_terms": ["internal codename"]
  },
  "metadata": {
    "external_id": "customer-job-123",
    "source": "sdk"
  }
}
```

文件输入使用 multipart：

```http
POST /v1/redactions
Content-Type: multipart/form-data
Idempotency-Key: <client-generated-key>
```

```text
request: application/json
file: binary
```

`request` 是 JSON 字符串：

```json
{
  "input": {
    "kind": "file",
    "type_hint": "pdf"
  },
  "metadata": {
    "external_id": "dify-run-456",
    "source": "dify"
  }
}
```

规则：

- `input` 必填。
- JSON create 只支持 `input.kind = "text"`。
- Multipart create 必须同时包含 `request` JSON 和一个非空 `file`。
- 只接受 canonical JSON text 和 multipart `request` JSON + `file` 两种 create shape。
- Public contract 不接受 `redaction_style`、模型名、runtime、供应商或模板名字段。
- `Idempotency-Key` 必填，长度为 8 到 255 个字符。
- `metadata` 用途是审计和追踪，不决定 policy、engine、billing、路由或幂等语义。

成功创建任务时返回 `202 Accepted`。Redaction 统一走 job 模型，不为小文本单独提供同步完成分支。

## 策略解析

`policy` 可选。服务端创建 job 前必须解析出 `effective_policy`，并把完整快照保存到 job 上用于审计和复现。

解析规则：

1. 请求传入 `policy` 时，使用 request policy，版本为 `request-v1`。
2. 请求省略 `policy` 时，使用 ModeIO 默认策略，版本为 `modeio-default-pii-v1`。

当前支持的 request policy 字段：

```json
{
  "enabled_categories": ["email", "phone", "id_number", "bank_card", "person_name", "address", "org"],
  "custom_terms": ["internal codename"]
}
```

`enabled_categories` 只控制内置类别，稳定取值为：

- `email`
- `phone`
- `id_number`
- `bank_card`
- `person_name`
- `address`
- `org`

省略 `enabled_categories` 时，服务端默认启用上述七类。传空数组表示不启用内置类别，只使用 `custom_terms`。未知类别或重复类别返回 `400 VALIDATION_FAILED`。

内置类别集合由 [decision-log.md](../records/decision-log.md) D009 定义，并由 D038 扩展为七类；类别集合变化的完整同步范围见 [change-routing.md](../change-routing.md) 的「内置脱敏类别集合」行。

`custom_terms` 是客户补充的自定义词条。它不替代内置类别；命中时，`detected_categories` 返回 `custom_term`。Public response 不回显 `custom_terms` 原文，只返回 `custom_terms_count`。

创建响应包含 policy summary：

```json
{
  "job_id": "redact_job_123",
  "request_id": "req_123",
  "status": "queued",
  "retry_after_seconds": 2,
  "policy": {
    "source": "request",
    "version": "request-v1",
    "enabled_categories": ["email", "phone"],
    "custom_terms_count": 1
  }
}
```

Redaction job response 不返回 `credits_reserved`、`credits_charged` 或 `usage`。额度检查、扣费、退款和修正写入内部用量记录和额度账本，由客户控制台和内部管理后台展示。

## 幂等创建

`POST /v1/redactions` 必须携带客户端生成的 `Idempotency-Key` header，并在同一次逻辑 create 操作的网络重试中复用同一个 key。缺失、空白、过短或过长时返回 `400 VALIDATION_FAILED`，不创建 job。

幂等范围：

- `account_id`
- `api_key_id`
- HTTP method
- path
- `Idempotency-Key`

幂等窗口为 24 小时。

同一个幂等键和相同请求指纹返回同一个创建结果，仍为 `202 Accepted`，并返回同一个 `job_id`。同一个幂等键如果被用于不同请求指纹，返回 `409 IDEMPOTENCY_KEY_REUSED`，不创建新 job。

请求指纹不保存原文或原始文件，只保存哈希。指纹输入包括 normalized envelope、输入内容 SHA-256、输入大小、服务端识别后的 `input_type`、`input.type_hint` 和 effective policy。`metadata` 不参与指纹：同一个幂等键的网络重试可以携带不同的审计追踪信息，不会触发冲突。

创建 job 前的字段校验失败不保存幂等结果。服务端已经开始创建并持久化 job 后，幂等结果必须能返回同一个 `job_id`，避免客户端重试创建重复任务。

## 查询脱敏任务

```http
GET /v1/redactions/{job_id}
```

完成响应：

```json
{
  "job_id": "redact_job_123",
  "request_id": "req_123",
  "status": "completed",
  "created_at": "2026-06-23T12:00:00Z",
  "policy": {
    "source": "modeio_default",
    "version": "modeio-default-pii-v1",
    "enabled_categories": ["email", "phone", "id_number", "bank_card", "person_name", "address", "org"],
    "custom_terms_count": 0
  },
  "input_type": "pdf",
  "redaction_style": "mask",
  "detected_categories": ["email", "phone"],
  "redaction_count": 8,
  "warnings": [],
  "output_file": {
    "filename": "contract.redacted.pdf",
    "mime_type": "application/pdf",
    "size_bytes": 245000,
    "expires_at": "2026-06-24T12:00:00Z",
    "download_url": "https://..."
  }
}
```

处理中响应：

```json
{
  "job_id": "redact_job_123",
  "request_id": "req_123",
  "status": "processing",
  "created_at": "2026-06-23T12:00:00Z",
  "policy": {
    "source": "request",
    "version": "request-v1",
    "enabled_categories": ["email"],
    "custom_terms_count": 2
  },
  "input_type": "pdf",
  "redaction_style": "mask",
  "retry_after_seconds": 2
}
```

`retry_after_seconds` 是 API 给客户端的建议轮询间隔。`queued` 和 `processing` 可以返回该字段；`completed`、`failed`、`unsupported` 和 `expired` 不需要返回该字段。Adapters 可以按该值轮询，但仍受各自运行时的执行时间上限约束。

`output_file.download_url` 是带签名 token 的 ModeIO API 下载 URL（`/download?token=...`），使用该 URL 下载不需要 API Key，有效期与 `output_file.expires_at` 一致。它不暴露对象存储内部路径。初始下载窗口为任务完成后 24 小时，具体失效时间以 `output_file.expires_at` 为准。

`output_file.mime_type` 和 `filename` 应匹配输出格式。文件名支持中文和其他 Unicode 字符；下载响应的 `Content-Disposition` 同时返回 ASCII fallback `filename` 和 RFC 6266 / RFC 5987 `filename*=UTF-8''...`。Markdown 输入返回 Markdown，不转成 HTML、PDF 或纯文本。

## RedactionJob 字段规则

`GET /v1/redactions/{job_id}` 返回统一的 `RedactionJob` 对象。客户端按 `status` 判断下一步行为。

所有状态都返回：

- `job_id`
- `request_id`
- `status`
- `policy`
- `created_at`

按状态返回：

| 状态 | 字段规则 |
|---|---|
| `queued` | 可以返回 `retry_after_seconds`。 |
| `processing` | 可以返回 `input_type`、`redaction_style`、`retry_after_seconds`。 |
| `completed` | 必须返回 `output_file`，可以返回 `input_type`、`redaction_style`、`detected_categories`、`redaction_count` 和 `warnings`。 |
| `failed` | 必须返回 `error`，不返回 `output_file`。 |
| `unsupported` | 必须返回 `error`，不返回 `output_file`。 |
| `expired` | 不返回 `output_file`，可以返回 `error`。 |

`output_file` 只在 `completed` 状态出现。`download_url` 只在 `output_file` 里出现。

状态枚举的完整取值以 openapi 的 `RedactionStatus` 为准。各状态对客户端的含义如下：

| 状态 | 含义 |
|---|---|
| `queued` | 任务已创建，等待 worker 处理。 |
| `processing` | worker 正在处理任务。 |
| `completed` | 任务完成，输出文件可在下载窗口内获取。 |
| `failed` | 处理过程中发生错误，或输出后验证发现泄漏导致不能返回输出。 |
| `unsupported` | 输入不在支持范围内，或结构无法验证、无法安全处理。 |
| `expired` | 任务或输出文件已过期。`completed -> expired` 由平台维护循环在 `output_file.expires_at` 过后执行，机制见 [api-gateway-job-flow.md](../designs/api-gateway-job-flow.md)。 |

当任务已经创建但处理失败时，`GET /v1/redactions/{job_id}` 可以返回 `200`，同时 job 状态为 `failed` 或 `unsupported`。job 内的 `error` 字段复用 API 的 Problem Details-compatible 错误形状。

`detected_categories` 是字符串数组，取值为 `email`、`phone`、`id_number`、`bank_card`、`person_name`、`address`、`org` 或 `custom_term`。它表示本次输出实际命中的类别，不表示本次启用的全部类别。

`redaction_count` 表示本次输出中完成脱敏处理的片段数量。它用于用户反馈、排查和测试，不作为精确隐私实体统计，也不作为计费公式的唯一依据。

`warnings` 是结构化数组。Public contract 锁定 `code`、`message` 和 `severity` 字段，不锁完整 warning code 枚举。Adapters 和客户控制台可以依赖 `code` 做展示或分支，不应解析 `message` 文案。

## 创建期错误语义

创建 `POST /v1/redactions` 时的错误统一为 Problem 形状，具体字段和示例见 openapi.yaml 的 `responses`。各错误的语义：

- `VALIDATION_FAILED`（`400`）：请求 envelope、input、policy 或 metadata 不符合 contract。
- `IDEMPOTENCY_KEY_REUSED`（`409`）：同一个 `Idempotency-Key` 被用于不同请求指纹时返回，不创建新 job。
- `PAYLOAD_TOO_LARGE`（`413`）：超过当前大小限制的请求在创建 job 前被拒绝，不预留额度。
- `UNSUPPORTED_FILE`（`415`）：文件类型不在当前输入范围内。

## 下载脱敏文件

```http
GET /v1/redactions/{job_id}/download
```

当任务已完成且输出仍在下载窗口内时，返回脱敏后文件。端点接受两种凭证之一：

- `Authorization: Bearer <modeio_api_key>`：直接 API 客户和 adapters 使用。
- `?token=<签名 token>`：job 响应里 `output_file.download_url` 自带该 token。token 由服务端签名密钥对 `job_id` 和输出过期时间做 HMAC-SHA256 计算，无状态验证，有效期与 `output_file.expires_at` 一致。持有 URL 即可在窗口内下载，adapter 可以把它作为兜底下载链接返回给工作流用户。

token 无效或两种凭证都缺失时返回 `401`。任务未完成返回 `409 JOB_NOT_READY`；输出过期返回 `410 OUTPUT_EXPIRED`。

## Adapter 轮询

Dify Redact adapter 使用同步轮询。Adapter 提交任务、轮询完成状态、下载脱敏后文件，并返回给 Dify。

Adapter 优先使用 `retry_after_seconds` 作为下一次查询的建议间隔。该字段是建议，不是完成时间承诺。

当前 Dify adapter 等待窗口跟随插件运行时配置，不暴露额外工具参数。`main.py` 将 Dify SDK 的 `MAX_REQUEST_TIMEOUT` 设为 300 秒；adapter 预留 30 秒给 create 和 download 网络耗时，因此轮询截止时间为 270 秒。自托管 Dify 的平台侧 `PLUGIN_DAEMON_TIMEOUT` 仍可能施加更外层的执行上限。

| 参数 | 值 |
|---|---:|
| 插件 `MAX_REQUEST_TIMEOUT` | 300 秒 |
| create/download 预留 | 30 秒 |
| 轮询截止时间 | 270 秒 |
| 默认轮询间隔 | 2 |
| 单次轮询间隔范围 | 1 到 10 |

如果 API 返回 `retry_after_seconds`，adapter 优先使用该值，但仍把单次轮询间隔限制在 1 到 10 秒之间；实现可以加入轻微 jitter。

如果任务超过 adapter 轮询截止时间，adapter 返回包含 `job_id`、`request_id`、`status` 和 `retry_after_seconds` 的结构化状态，不声称脱敏已经完成，也不把任务标记为失败。

## Dify Adapter 返回

`redact_text` 成功时：

- `text`：脱敏后的文本或 Markdown，是主输出。
- `json`：结构化元数据，包括 `job_id`、`request_id`、`status`、`input_type`、`policy`、`redaction_count`、`detected_categories` 和 `warnings`。
- `files`：空。

`redact_file` 成功时：

- `files`：脱敏后同格式文件，是主输出。
- `json`：结构化元数据，包括 `job_id`、`request_id`、`status`、`input_type`、`policy`、`redaction_count`、`detected_categories`、`warnings` 和 `download_url`。

失败、超时或不支持时，adapter 返回结构化 JSON，不返回脱敏文件或脱敏文本。

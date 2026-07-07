# Adapter Contract

本页记录 ModeIO adapters 的接入规则。当前实现范围是 Dify Redact adapter；未来 Coze、MCP、skills、SDK 和客户自研代码都按同一规则接入。

## 接口

Adapter 的调用入口是 ModeIO public Redaction Job API：

- `POST /v1/redactions`
- `GET /v1/redactions/{job_id}`
- `GET /v1/redactions/{job_id}/download`

字段、状态、错误形状和幂等语义以 `../../packages/contracts/openapi.yaml` 和 [redact-api.md](./redact-api.md) 为准。

## 请求规则

- 每次 Redaction create 必须带客户端生成的 `Idempotency-Key`。
- 同一次逻辑 create 的网络重试复用同一个 key。
- 不同输入、不同文件或不同 policy 使用不同 key。
- Adapter 可以传 `metadata.source` 和 `metadata.external_id` 作为审计和追踪信息。
- Adapter 可以发送 canonical `policy.enabled_categories` 和 `policy.custom_terms`，也可以省略 `policy` 使用 ModeIO 默认策略。

## 输出规则

Adapter 向渠道返回的内容分两部分，元数据字段对 public 契约透传：同名、同义、不加工。

- 结果本体：文本输入返回脱敏后文本；文件输入返回渠道的文件输出，文件名与 MIME 类型取自 `output_file`。
- 元数据：`job_id`、`redaction_count`、`detected_categories`、`warnings` 按 public 契约原样透传；渠道支持结构化输出时以结构化形式提供。
- 失败：终态 `failed`/`unsupported`/`expired` 与 4xx/5xx 把 Problem 的 `code` 和 `detail` 作为渠道错误信息返回，不吞错误、不重写文案。
- 脱敏质量由引擎与 public 契约承诺，adapter 不做输出内容的二次判断或修饰。

public 契约新增引擎产出字段时，adapter 的义务是跟随透传；字段语义以 `../../packages/contracts/openapi.yaml` 为准。

## 边界

Adapter 负责外部渠道格式转换、create、poll、download 和渠道返回包装。

Adapter 不负责：

- policy resolution；
- 计费、扣费、额度或账本；
- 文件处理、模型调用或输出验证；
- 对象存储读写；
- 数据库读写；
- 内部 job 状态写入。

Adapter 代码不得 import 或调用 `apps/api`、`workers`、`engines`、数据库、对象存储、billing 或内部 policy 模块。

## Dify Redact

Dify Redact provider 展示名是 `ModeIO Redact`，插件命名空间是 `modeio_redact`。

Provider credentials 固定为：

- `base_url`：ModeIO API 地址，必须是 `http` 或 `https` URL。
- `api_key`：ModeIO API Key，用作 `Authorization: Bearer <modeio_api_key>`。

Provider 暴露两个工具：

- `redact_text`
- `redact_file`

## 当前实现

Dify Redact adapter 的当前代码入口是 `../../adapters/dify-redact`。当前代码范围包含 Dify plugin skeleton、provider credentials、`redact_text` / `redact_file` 的 public API create、poll、download 和 Dify 输出包装；package 发布不在当前范围，状态见 [current-state.md](../current-state.md)。

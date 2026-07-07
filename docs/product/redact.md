# Redact 产品规格

Redact 处理受支持文本和文档，返回脱敏后的版本。它不提供映射表、恢复功能、反向还原或可恢复匿名化流程。输出不可逆的硬规则见 [../architecture/invariants.md](../architecture/invariants.md)，不可逆的实现细节见 [redaction-output-rules.md](../security-compliance/redaction-output-rules.md)。

Redaction 是 ModeIO API Platform 当前唯一已定义的能力。直接 API 客户、Dify、扣子、MCP、skills、SDK 和客户自研代码都通过同一个 Redaction Job API 接入；渠道差异属于 adapter 输入输出包装，不改变服务端 job contract。

## 范围

必须支持的输入类型：

| 输入 | API `input_type` | 输出 |
|---|---|---|
| JSON `input.kind = text` | `text` / `markdown` | 纯文本或 Markdown。 |
| `.txt` | `text` | 纯文本文件。 |
| `.md` / `.markdown` | `markdown` | Markdown 源文本。 |
| `.docx` | `docx` | DOCX 文件。 |
| 带文字层的 `.pdf` | `pdf` | PDF 文件。 |
| `.pptx` | `pptx` | PPTX 文件。 |

各内容类型的实现进度见 [current-state.md](../current-state.md)。请求字段、大小限制、状态和错误形状见 [redact-api.md](../contracts/redact-api.md) 与 `../../packages/contracts/openapi.yaml`。Adapter 接入规则见 [adapter-contract.md](../contracts/adapter-contract.md)。安全底线见 [redaction-output-rules.md](../security-compliance/redaction-output-rules.md)。

## 接入方式

所有 adapters 都是轻量客户端，调用入口是 ModeIO API。当前 Dify adapter 固定暴露两个工具：

- `redact_text`：工作流作者提供文本变量，Dify adapter 调用 Redact 创建端点提交文本。
- `redact_file`：工作流作者提供文件变量，Dify adapter 调用 Redact 创建端点提交文件。

`redact_file` 不暴露文件类型选择控件。Dify adapter 可以根据 Dify 文件元数据、文件名、扩展名和 MIME 信息自动给出 `input.type_hint`；服务端负责真实输入类型校验。

一次 Redact 任务只处理一个内容来源。文本通过 JSON envelope 提交；文件通过 multipart `request` JSON + `file` binary 提交。

请求字段、端点、幂等键和 adapter 等待窗口（默认值与可配置范围）见 [redact-api.md](../contracts/redact-api.md) 与 `../../packages/contracts/openapi.yaml`。等待超时返回仍在处理的结构化状态，任务状态保持不变。

## 策略

Redact API 接收 canonical policy：明确类别和自定义词条。Adapter 或客户控制台 UI 可以提供模板体验，并在提交前展开为 policy。调用方也可以省略 `policy`，由平台解析 ModeIO 默认策略。

API 层稳定支持：

- 内置类别：`email`、`phone`、`id_number`、`bank_card`、`person_name`、`address`、`org`。
- 自定义词条：`custom_terms`。
- 默认行为：省略 `policy` 时使用 ModeIO 默认策略；request policy 省略 `enabled_categories` 时七个内置类别全开，`custom_terms` 为空。

`custom_term` 是输出里的命中类别，表示自定义词条命中；它与 `enabled_categories` 的内置类别分开。

内置类别集合已扩展至七类，新增 `person_name`、`address`、`org`；四个模式类别由规则检测，三个语义类别由供应商 LLM 抽取并经引文回贴定位。决定见 [decision-log.md](../records/decision-log.md) D038，机制见 [redact-engine.md](../designs/redact-engine.md)。

Adapter / 客户控制台 UI 层可以提供这些模板：

| 模板 | 展开后的策略 |
|---|---|
| Standard | 启用七个内置类别，可追加 `custom_terms`。 |
| Contact only | 启用 `email`、`phone`，可追加 `custom_terms`。 |
| Custom | 用户自行勾选内置类别，并可追加 `custom_terms`。 |

服务端不保存模板名，也不把模板名作为行为字段。模板名称、默认勾选项和模板数量属于 adapter / 客户控制台 UI 层。

服务端在 job 上保存完整 effective policy snapshot，用于审计和复现；public response 返回 policy summary，不回显 `custom_terms` 原文。

## 输出

主要输出是脱敏后的文本或文件。Dify adapter 的 `redact_text` 把脱敏文本作为主输出，同时返回结构化元数据；`redact_file` 把脱敏后同格式文件作为主输出，同时返回结构化元数据和 `download_url` 下载链接。直接 API 客户按同一个 job response 和 download contract 读取结果。辅助元数据包括请求 ID、任务 ID、状态、命中类别、脱敏次数和 warning。额度扣费不放在 Redact job response 中，由客户控制台从用量记录和额度账本展示。

默认脱敏样式是不可逆 `mask`（规则见 [../architecture/invariants.md](../architecture/invariants.md)）。如果安全验证无法通过，系统返回结构化失败或不支持结果，不返回可能泄露原文的文件。

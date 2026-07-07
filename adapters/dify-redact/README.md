# Dify Redact Adapter

ModeIO Redact 的 Dify adapter。它的 Dify 侧包形态是 tool plugin，但 ModeIO 仓库内按 adapter 管理。

Adapter 接入规则见 [adapter-contract.md](../../docs/contracts/adapter-contract.md)。外部字段、状态枚举、错误形状（含 `Idempotency-Key` 复用冲突）、轮询参数边界和 Dify 输出字段清单以 [redact-api.md](../../docs/contracts/redact-api.md) 和 `../../packages/contracts/openapi.yaml` 为准。本文件承载 Dify adapter 特有的身份、工具拆分和边界。

## 身份

- Provider display name: `ModeIO Redact`.
- Dify package namespace: `modeio_redact`.
- Repository folder: `adapters/dify-redact`.

## 插件结构

```text
manifest.yaml
main.py
requirements.txt
provider/
  modeio_redact.yaml
  modeio_redact.py
tools/
  redact_text.yaml
  redact_text.py
  redact_file.yaml
  redact_file.py
_assets/
  icon.svg
  icon-dark.svg
```

## Provider credentials

Provider credentials 与 [adapter-contract.md](../../docs/contracts/adapter-contract.md) 保持一致：

- `base_url`: ModeIO API 地址，必须是 `http` 或 `https` URL。
- `api_key`: ModeIO API Key，用作 `Authorization: Bearer <modeio_api_key>`。

凭证保存时只做本地格式校验：`base_url` 非空且是 HTTP(S) URL，`api_key` 非空。校验不请求 ModeIO API，避免依赖本地 API 服务状态。

## 工具形态

Dify provider 暴露两个工具：

- `redact_text`: accepts one text input and sends an `application/json` canonical create envelope to `POST /v1/redactions`.
- `redact_file`: accepts one file input and sends multipart `request` JSON + `file` to `POST /v1/redactions`.

`redact_file` auto-detects the input type from Dify file metadata, filename, extension,
and MIME information. It may send `input.type_hint`, but ModeIO API remains the final
validator for real input type and support status.

两个工具共享同一个 client flow：create Redact job、poll job status、download output，再把结果返回给 Dify。请求体、状态语义和错误形状以 [redact-api.md](../../docs/contracts/redact-api.md) 为准。

Adapter 可以提供 Standard、Contact only、Custom 等策略模板 UI，但不得把模板名发送给 API。它可以发送 canonical `policy.enabled_categories` 和 `policy.custom_terms`，也可以省略 `policy` 使用 ModeIO 默认策略。

## 用法

在 Dify provider 凭证中配置：

```text
base_url = http://localhost:8787
api_key = <modeio_api_key>
```

`redact_text` 参数：

```text
text = 需要脱敏的文本
```

`redact_text` 创建 JSON request：

```json
{
  "input": {
    "kind": "text",
    "text": "<text>",
    "content_type": "text/plain"
  },
  "metadata": {
    "source": "dify"
  }
}
```

`redact_file` 参数：

```text
file = Dify 上传文件
```

本地 remote debug 时，Dify 可能给插件传相对文件 URL，例如 `/files/.../file-preview?...`。插件目录 `.env` 需要配置 Dify web 基地址：

```text
FILES_URL=http://localhost
```

如果 Dify 页面不是 `http://localhost`，这里填浏览器中打开 Dify 的 origin，例如 `http://localhost:8080`。

`redact_file` 创建 multipart request，字段为 `request` JSON 和 `file` binary。Adapter 根据 Dify file 的 `mime_type`、`filename` 和 `extension` 推断 `input.type_hint`，支持推断值为 `text`、`markdown`、`docx`、`pdf`、`pptx`。

## 创建幂等

Redaction create requires `Idempotency-Key`; both tools send it to `POST /v1/redactions`.

- 每次 Dify tool invoke 生成一个 `dify-redact-text-<uuid>` 或 `dify-redact-file-<uuid>` 幂等键。
- 同一次 create 请求的 transport retry 复用同一个 key。
- 不同文件、不同文本输入或不同 policy 不复用 key。
- create header helper 在构造请求前拒绝空白 key。

复用冲突的错误形状见 [redact-api.md](../../docs/contracts/redact-api.md)；命中时 adapter 返回结构化错误，不自动换新 key 重试。

## 轮询

Adapter 按 `../../packages/contracts/openapi.yaml` 暴露的 `retry_after_seconds` 决定下次轮询节奏；单次间隔 clamp 到 1 到 10 秒。整体等待时长跟随插件运行时配置：`main.py` 将 Dify SDK 的 `MAX_REQUEST_TIMEOUT` 设为 300 秒，adapter 预留 30 秒给 create 和 download 网络耗时，因此轮询截止时间为 270 秒。等待超时表示 adapter 停止等待；ModeIO job 状态保持不变，超时返回结构化 JSON。自托管 Dify 仍可能通过平台侧 `PLUGIN_DAEMON_TIMEOUT` 设置更外层的执行上限。

重试策略：

- create 请求遇到 transport exception 时最多重试 1 次，复用同一个 `Idempotency-Key`。
- create、poll 和 download 收到 HTTP Problem 时不重试，直接把 `code` 和 `detail` 返回给 Dify。
- poll 使用 API 返回的 `retry_after_seconds` 控制下一次 GET；GET 请求本身不做额外 transport retry。

## Dify 输出

`redact_text` 返回脱敏文本 / Markdown，`redact_file` 返回同格式文件 blob，两者都附带 job 元数据。具体 JSON 字段清单以 [redact-api.md](../../docs/contracts/redact-api.md) 为准。对失败、不支持、过期或仍在处理的超时状态返回结构化 JSON，并且只有 ModeIO job 为 `completed` 时才返回脱敏文件或脱敏文本。

`redact_text` 成功时返回：

- `text` message：download 端点返回的 UTF-8 文本或 Markdown。
- `json` message：`job_id`、`request_id`、`status`、`input_type`、`policy`、`redaction_count`、`detected_categories`、`warnings`。

`redact_file` 成功时返回：

- `blob` message：download 端点返回的文件 bytes，`meta.filename` 和 `meta.mime_type` 取自 `output_file`。
- `json` message：`job_id`、`request_id`、`status`、`input_type`、`policy`、`redaction_count`、`detected_categories`、`warnings`、`download_url`。

失败、终态非 `completed` 或 HTTP Problem 时返回 `json` message，不返回脱敏文本或文件。JSON 中保留 Problem 的 `code`、`detail` 和完整 `problem`。

## 校验

Dify plugin skeleton 校验：

```powershell
dify plugin package adapters/dify-redact --output_path $env:TEMP\modeio-redact.difypkg
```

仓库检查：

```powershell
npm run check
```

Python 测试：

```powershell
npm run test:python
```

## 边界

- Thin client only.
- Calls ModeIO API for create, poll, and download.
- Does not call `engines/`, the database, object storage, billing logic, model providers, or internal policy code.

完整边界见 [adapter-contract.md](../../docs/contracts/adapter-contract.md) 和 [invariants.md](../../docs/architecture/invariants.md)；实现状态见 [current-state.md](../../docs/current-state.md)。

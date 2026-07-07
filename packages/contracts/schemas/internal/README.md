# internal schemas

跨运行时或跨语言共享的内部 JSON Schema 放在这里。它们不是公开 API，不进入 `openapi.yaml`。

Schema 文件：

| 文件 | 用途 |
|---|---|
| `redaction-job-work-item.schema.json` | worker 领取和处理 Redact job 时读取的 job 行子集。 |
| `redaction-worker-result.schema.json` | worker 写回 job 终态、输出元数据或错误时使用的内部形状。`provider_trace` 当前不落库，仅在接缝上校验。 |
| `redaction-engine-request.schema.json` | worker 调用 Redact engine 时传入的可序列化 request metadata；原始 bytes 走 Python in-process 参数。engine 用不到的客户审计信息（`request_metadata_json`）不进入本契约。 |
| `redaction-engine-result.schema.json` | Redact engine 返回给 worker 的状态、输出 metadata、warning、error 和 provider trace。 |
| `usage-settlement-input.schema.json` | `apps/api` 在 job 终态后写 `UsageRecord` 和额度账本前使用的结算输入。 |

规则：

- 内部 schema 不放产品策略、计费公式或模型供应商选择。
- 单写者边界（worker 不写 `UsageRecord` / `CreditLedgerEntry`）和外部 API 形状以契约为准等硬规则，见 [invariants.md](../../../../docs/architecture/invariants.md)；外部 API 字段仍以 `../../openapi.yaml` 为准。

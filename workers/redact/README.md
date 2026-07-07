# Redact Worker

后台进程：从 Postgres job table 领取待处理的 Redact job（加锁防重复领取），通过 Redaction engine request/result contract 调用 `engines/redact`，把输出写到对象存储，再把 job 置为终态（状态、输出元数据、锁释放）。当前 engine 是 pass-through baseline；不可逆脱敏是 Redact Processing 的目标和硬规则。不暴露公开 API，不写 `UsageRecord` 或 `CreditLedgerEntry`。

- 主链路与 job 状态流转：[api-gateway-job-flow.md](../../docs/designs/api-gateway-job-flow.md)
- Worker / engine 内部 schema：`../../packages/contracts/schemas/internal/`
- 实现状态（领取 / 锁 / 终态、支持的输入）：[current-state.md](../../docs/current-state.md)
- 边界与硬规则（单写者、不长期保存原始文件）：[invariants.md](../../docs/architecture/invariants.md)

# Redact Engine

内部引擎边界：目标是对输入做**不可逆**脱敏，遮盖必须真正移除原文；视觉覆盖无法满足安全底线。worker 通过 Redaction engine request/result contract 调用本模块；原始 bytes 走 Python in-process 参数，不进入 JSON schema。当前实现接通文本、Markdown 和带文字层 PDF；DOCX/PPTX 在安全管线接入前返回 `unsupported`。实现状态见 [current-state.md](../../docs/current-state.md)。引擎不处理 API Key、账户、支付或控制台逻辑。

- 文档处理链路（解析、mask、输出后验证目标）：[redact-document-pipeline.md](../../docs/designs/redact-document-pipeline.md)
- Worker / engine 内部 schema：`../../packages/contracts/schemas/internal/`
- 不可逆和泄漏复检的安全底线：[redaction-output-rules.md](../../docs/security-compliance/redaction-output-rules.md)
- 实现状态：[current-state.md](../../docs/current-state.md)

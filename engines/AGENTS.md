# engines 目录规则

- 引擎的发布范围面向 worker 内部调用；公开 SDK 不从这里发布。
- 边界与硬规则见 [invariants.md](../docs/architecture/invariants.md)；模块责任见 [module-ownership.md](../docs/architecture/module-ownership.md)。
- 文档处理、安全验证或供应商策略变化，同步 [redact-document-pipeline.md](../docs/designs/redact-document-pipeline.md) 和 `../docs/security-compliance/`。

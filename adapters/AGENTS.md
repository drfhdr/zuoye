# adapters 目录规则

- Adapter 是调用 ModeIO API 的轻量客户端；Dify、Coze、MCP、skills、SDK 和客户代码属于接入渠道，产品边界在 ModeIO API Platform。
- 边界与硬规则见 [invariants.md](../docs/architecture/invariants.md)；模块责任见 [module-ownership.md](../docs/architecture/module-ownership.md)。
- Adapter 输入输出以 [adapter-contract.md](../docs/contracts/adapter-contract.md) 和 [redact-api.md](../docs/contracts/redact-api.md) 为准；Dify 打包、分发或 Marketplace 来源变化，同步 [source-index.md](../docs/records/source-index.md)。

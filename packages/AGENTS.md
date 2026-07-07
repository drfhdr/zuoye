# packages 目录规则

- `contracts` 是 adapters、API、worker 和测试之间的接口事实来源。
- 边界与硬规则见 [invariants.md](../docs/architecture/invariants.md)；模块责任见 [module-ownership.md](../docs/architecture/module-ownership.md)。
- 外部 API 字段以 `contracts/openapi.yaml` 为准；Console/Admin internal API 以 `contracts/openapi.internal.yaml` 为准；API-worker-engine 内部形状以 `contracts/schemas/internal/` 为准。
- 生成代码必须可重复生成，不手工修改生成产物。

# workers 目录规则

- worker 处理排队任务、调用内部引擎、写输出、更新 job 终态并 best-effort 删除输入对象。
- 边界与硬规则见 [invariants.md](../docs/architecture/invariants.md)；模块责任见 [module-ownership.md](../docs/architecture/module-ownership.md)。
- 写回形状变化同步 `../packages/contracts/schemas/internal/`；领取、锁和重试时序变化同步 [api-gateway-job-flow.md](../docs/designs/api-gateway-job-flow.md)（时序数值以 `redact/main.py` 常量为准）。

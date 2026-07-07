# apps 目录规则

- `web` 是客户控制台 / 内部管理后台前端，`api` 是平台 API 入口（认证、API Key、额度、任务、下载、用量、后台管理和维护循环）。
- 边界与硬规则见 [invariants.md](../docs/architecture/invariants.md)；模块责任见 [module-ownership.md](../docs/architecture/module-ownership.md)。
- API 形状变化先改 `../packages/contracts/` 的机器契约，再改实现，再同步 `../docs/contracts/` 的契约说明文档；控制台范围变化同步 `../docs/product/`。
- 改 `web` 界面前读 [web-design.md](../docs/product/web-design.md)：只使用其中定义的 token 与组件配方，不发明新颜色、字号或间距；规格未覆盖的先补规格。

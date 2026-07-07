# docs 目录规则

`docs/` 承载长期有用的产品、架构、契约、设计、安全、交付和决策文档。文件归类和更新模式以 [documentation-model.md](./documentation-model.md) 的文件归类表为准；变更归属、同步事实源和验证入口以 [change-routing.md](./change-routing.md) 为准。

## 模板

- 产品规格：[product/_template.md](./product/_template.md)
- 接口契约语义：[contracts/_template.md](./contracts/_template.md)
- 跨模块技术设计：[designs/_template.md](./designs/_template.md)
- Decision note：[records/decision-notes/_template.md](./records/decision-notes/_template.md)

## 新增文档流程

1. 按 [documentation-model.md](./documentation-model.md) 的写作边界确认内容属于长期文档。
2. 选择归属目录，复制对应模板。
3. 新目录或新的顶层文档在 [documentation-model.md](./documentation-model.md) 的文件归类注册；影响变更分流时同步 [change-routing.md](./change-routing.md)。
4. 从上级入口文档补链接，跑 `npm run check:docs` 验证路径和归类。

## 移动与删除

移动或删除长期文档时，同步 [documentation-model.md](./documentation-model.md) 的文件归类和 [change-routing.md](./change-routing.md) 的相关行，跑 `npm run check:docs` 确认没有断链。

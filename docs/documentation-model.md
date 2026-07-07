# 文档模型

本页定义 ModeIO 文档的目的、更新模式和追溯规则。变更分流见 [change-routing.md](./change-routing.md)，文字表达规则见 [language-rules.md](./language-rules.md)。

## 更新模式

| 模式 | 用途 | 更新规则 |
|---|---|---|
| 稳定入口 | 仓库定位、工作规则、上手快照和语言规则。 | 默认不随功能开发改动；用户明确要求、仓库定位变化或文档系统规则变化时更新。 |
| 同步文档 | 当前事实、接口契约、产品范围、架构边界、技术设计、交付规则和安全合规。 | 对应代码、contract、运行状态、产品范围或部署假设变化时同步更新。 |
| 追加记录 | 决策、外部来源、取舍和历史背景。 | 追加新条目、补充复查信息或标记 superseded；不重写历史判断。 |

## 文件归类

| 文件或目录 | 模式 | 目的 |
|---|---|---|
| [README.md](../README.md) | 稳定入口 | 仓库门面、产品定位、目录地图和核心入口。 |
| [AGENTS.md](../AGENTS.md)、目录内 `AGENTS.md` | 稳定入口 | Agent 工作顺序、目录规则和同步规则入口。 |
| [documentation-model.md](./documentation-model.md)（本页） | 稳定入口 | 文档目的、更新模式和追溯规则；文档系统规则变化时更新。 |
| [language-rules.md](./language-rules.md) | 稳定入口 | 中文写作、导航命名和表达风格规则。 |
| [start-here.md](./start-here.md) | 稳定入口 | 一次性上手快照；日常事实源以 [change-routing.md](./change-routing.md)、[current-state.md](./current-state.md) 和 contract 文档为准。 |
| [change-routing.md](./change-routing.md) | 同步文档 | 变更归属、同步事实源和验证入口。 |
| [current-state.md](./current-state.md) | 同步文档 | 当前运行时、脚本、页面、adapter、worker 和 engine 状态。 |
| [glossary.md](./glossary.md) | 同步文档 | 领域概念的统一定义与用词取舍；字段与枚举以机器契约为事实源。 |
| `contracts/`、`../packages/contracts/` | 同步文档 | Public OpenAPI、internal OpenAPI 和内部 JSON Schema。 |
| `product/` | 同步文档 | 用户可见能力、产品目标和范围边界。 |
| `architecture/` | 同步文档 | 模块责任、调用方向、写入权、部署边界和硬规则。 |
| `designs/` | 同步文档 | 跨模块方案、数据去向、失败处理和接口影响。 |
| `security-compliance/` | 同步文档 | 数据处理、模型供应商政策和脱敏输出安全要求。 |
| `delivery/`、`../.github/` | 同步文档 | 协作流程、本地开发环境、PR 模板、测试证据和 CI 规则。 |
| 代码目录内 `README.md`（`adapters/`、`apps/`、`engines/`、`workers/`、`packages/`、`test-assets/`） | 同步文档 | 模块角色、本地用法和边界指针。 |
| [records/decision-log.md](./records/decision-log.md) | 追加记录 | 决策索引和当前生效状态。 |
| `records/decision-notes/` | 追加记录 | 单个重大决定的背景、取舍和影响。 |
| [records/source-index.md](./records/source-index.md) | 追加记录 | 外部来源、支持内容、复查触发和最后检查时间。 |

## 事实源

| 事实类型 | 事实源 |
|---|---|
| 外部 API 字段、枚举、错误形状、大小限制 | `../packages/contracts/openapi.yaml` |
| 客户控制台和内部管理后台 internal API | `../packages/contracts/openapi.internal.yaml` |
| API、worker、engine 和 settlement 的内部共享形状 | `../packages/contracts/schemas/internal/` |
| 数据库表、字段、索引和约束 | `../apps/api/src/db/migrations/`、`../apps/api/src/db/schema.ts` |
| 当前 runtime 能力和缺口 | [current-state.md](./current-state.md)，并以代码和验证命令为证据 |
| 模块边界和禁止方向 | [architecture/invariants.md](./architecture/invariants.md)、[architecture/module-ownership.md](./architecture/module-ownership.md) |
| 外部资料影响的判断 | [records/source-index.md](./records/source-index.md) 和对应 decision note |
| 难以逆转的决定 | [records/decision-log.md](./records/decision-log.md) 和 `records/decision-notes/` |

其他文档引用事实源，不重复维护字段表、状态枚举或完整接口示例。

## 更新触发

变更类型、同步事实源和验证入口以 [change-routing.md](./change-routing.md) 的变更归属表为单一矩阵。本页维护更新模式、文件归类和追溯规则，不重复维护该矩阵。

## 维护节律

- 稳定入口文档每季度复查一次，检查三件事：规则是否仍被遵守、哪些规则该升级成检查脚本、哪些行可以删。
- 给 `AGENTS.md` 或目录规则新增指令行，需要对应一次真实发生的错误；没有错误案例的规则不进指令文件。
- Claude/Codex 大版本更新后，重审 `AGENTS.md` 中针对旧模型行为的规则。

## 追溯规则

- 同步文档改动必须能指向代码、contract、验证命令、产品决定或外部来源。
- 追加记录使用新增条目、补充复查信息或 superseded 标记表达变化。
- PR 描述记录未同步文档的原因；review 时按本页和 [change-routing.md](./change-routing.md) 检查事实源、变更归属和验证证据。
- 外部来源进入 [source-index.md](./records/source-index.md) 后，写清支持内容、用于哪些文档、复查时间和最后检查日期。
- 当前未实现能力保留在产品目标或设计目标中；进入 contract、current-state 或当前流程图前，需要 runtime、DB、route、页面或测试证据支撑。

## 写作边界

- 主题文档承载定下来的内容，不写聊天过程和临时讨论。
- PR 背景、任务来源和短期排期留在 issue、PR 或项目管理工具。
- 字段规则、状态枚举和错误形状以机器 contract 为准；Markdown 承载契约说明。
- 代码可直接说明的局部实现不单独写长期文档；跨模块责任、接口边界、风险和证据进入长期文档。
- 未拍板的问题留在对应主题文档或设计文档，不写成已锁定事实。
- 目录 `AGENTS.md` 承载目录规则和文档指针，保持 10 行左右；模块 `README.md` 承载模块角色和本地用法。
- CLAUDE.md 保持 `@AGENTS.md` 引用，并以同样方式常驻引用 [language-rules.md](./language-rules.md)：语言规则是每次输出都要应用的行为约束，随会话加载。其余文档链接不改为 `@import`——import 在会话启动时全量加载，会破坏按需加载的渐进披露。
- 新建目录级 `AGENTS.md` 的条件是该目录出现无法用一行指针表达的局部规则；新建后在 [change-routing.md](./change-routing.md) 的大目录分流注册。

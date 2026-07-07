# Agent 工作规则

## 执行顺序

共同骨架：

1. 读 [README.md](./README.md) 定位仓库，按下表判断任务类型。
2. 按 [docs/change-routing.md](./docs/change-routing.md) 的变更归属找到事实源和验证入口；进入子目录时读最近的 `AGENTS.md`。
3. 完成改动后运行对应验证入口，按 [docs/documentation-model.md](./docs/documentation-model.md) 的追溯规则检查同步文档和追加记录。

| 任务类型 | 额外先读 | 顺序约束 |
|---|---|---|
| 调研或答疑 | 无 | 只读，不产生同步义务；结论不主动写进长期文档 |
| 模块内实现 | 相关 `docs/designs/` | 实现 -> 验证 -> 运行状态变化同步 [docs/current-state.md](./docs/current-state.md) |
| 接口或契约变化 | [docs/contracts/api-overview.md](./docs/contracts/api-overview.md) | 先改机器契约，再改实现，再同步契约说明文档 |
| 跨模块方案 | [docs/designs/_template.md](./docs/designs/_template.md) | 先写设计文档收敛方案，难以逆转的决定追加 [docs/records/decision-log.md](./docs/records/decision-log.md)；实现阶段按上两行执行 |
| 文档改动 | [docs/documentation-model.md](./docs/documentation-model.md)、[docs/language-rules.md](./docs/language-rules.md) | 新增长期文档走 [docs/AGENTS.md](./docs/AGENTS.md) 的新增文档流程；收尾跑 `npm run check:docs` |

缺陷修复按触碰的层归类：只动实现按模块内实现执行；动到字段、状态或错误形状按接口或契约变化执行。

## 硬边界

- 跨模块硬规则、禁止方向和单写者边界见 [docs/architecture/invariants.md](./docs/architecture/invariants.md)。
- Adapter 只调用 ModeIO API，不嵌入内部引擎、计费或策略逻辑。

## Review guidelines

评审意见用中文，行文遵守 [docs/language-rules.md](./docs/language-rules.md)。开头先给两三句总评：PR 做了什么、是否达成关联 issue 的验收标准、主要风险在哪。

每条意见按四部分展开，不写只有结论的单行意见：问题（哪个文件哪一行、现象是什么）；影响（不修会发生什么可观察的后果）；依据（违反的规则或文档，指到具体文件与小节，没有明确依据的意见降为 P2）；修复（具体改法，能给代码或文案示例就给示例；P2 可只写问题与修复）。

优先级标记：

- P0（阻塞）：违反 [docs/architecture/invariants.md](./docs/architecture/invariants.md) 硬边界；mask 输出可逆或原文可从输出恢复；公开 API 响应泄露内部字段（object key、key hash、custom_terms 原文）；契约与实现不一致。
- P1（应修复）：改动命中 [docs/change-routing.md](./docs/change-routing.md) 变更归属表但未同步对应事实源、PR 描述也未说明原因；关联 issue 验收标准要求的行为在 diff 与测试证据中不可见；改动越出关联 issue 的非目标；接口变化未先改 `packages/contracts/` 机器契约。
- P2（建议）：`docs/` 下 markdown 改动违反 [docs/language-rules.md](./docs/language-rules.md)；缺少 [docs/delivery/testing-strategy.md](./docs/delivery/testing-strategy.md) 要求的最低测试证据。

不重复 CI 已覆盖的检查（typecheck、schema 校验、OpenAPI lint、边界脚本、密钥扫描），不提格式化工具管辖的风格问题。

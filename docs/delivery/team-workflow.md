# 团队工作流

## 仓库

使用一个名为 `modeio-integration-platform` 的私有 GitHub 单仓库。

## 日常流程

任务来源不写进长期文档；本页只规定协作边界。变更分流见 [change-routing.md](../change-routing.md)，文档更新模式见 [documentation-model.md](../documentation-model.md)，目录规则见根 [AGENTS.md](../../AGENTS.md)。

日常协作流程：

0. 开发方向用带 `epic` 标签的 Issue 承载（表单 `.github/ISSUE_TEMPLATE/epic.yml`）：任务卡以 sub-issue 挂载，进度由子任务推导；设计未定的方向先挂一张 Spike 任务（`spike` 标签，产出 `docs/designs/` 方案文档），方案合并后再拆实现卡。每周一次把拆分完成且无阻塞的卡从 Backlog 提到 Ready。
1. 任务用 GitHub Issue 表单（`.github/ISSUE_TEMPLATE/task.yml`）建卡：背景/范围/非目标/同步义务/验收标准五字段齐全才可认领。拆分以功能或自包含单元为界：一张卡对应一个完成后可观察的能力变化；骨架、共享基建、测试样本这类内部产物归入交付它们的能力卡，不独立成卡；不以工程耗时为拆分依据。背景与目标按「现状 → 完成后的行为 → 实现思路 → 技术依据」组织，前三层用产品语言描述可观察行为，设计文档引用与代码锚点集中在技术依据；可复用的接口与机制定型先进 `docs/designs/`，卡片引用对应小节。验收标准用可复现行为和命令输出表达，与「完成后的行为」对应，不以截图为验收要件；界面行为由评审者本地复现或自动化断言验证；没有定义来源的量化指标不进卡。依赖与可并行关系在卡内标注。卡片定义期望效果与约束，实现方式由认领者决定。适合新人上手的卡打 `good first issue` 标签。一个任务 = 一个分支 = 一个 PR，合并即关卡。
2. 开短功能分支实现。实现或评审中发现范围外的明显不合理设置，多为早期架构决定的遗留：小修随当前任务处理，先在任务卡范围中补充说明，PR 描述写明改动与理由；超出小修体量的另开卡。
3. 按 [.github/pull_request_template.md](../../.github/pull_request_template.md) 填写 PR，并附测试证据。PR 描述用 `Closes #任务编号` 关联任务卡：合并时卡片自动关闭并进 Done，看板状态流转依赖这一行。
4. 验收分层：CI 全绿是合并前置；agent 评审先行（Codex code review 常驻自动评审每个 PR，追问用 `@codex` 提及；更深的本地检查按需跑 code review）；人工验收只看三件事——验收标准的行为证据、契约与边界相关 diff、是否越出非目标。
5. agent 或成员在同类任务上反复出错时，响应是四选一：补 [change-routing.md](../change-routing.md) 路由行、把规则升级成检查脚本、修对应文档、新增脚本或工具；不加长提示词或指令文件。验收不过的模式化问题同样走这四条。

## 开发密钥

可共享配置写在 `.env.example`。开发者本地复制为 `.env` 后，从共享密码库或 owner 获取真实 key 填入本机；GitHub secret 用于 CI/CD 注入。

## 分支

使用短功能分支：

```text
feature/redact-job-api
feature/dify-redact-adapter
feature/billing-credits
feature/redact-worker-docx
```

与 main 的同步时机：

- 切新分支前先 `git fetch`，从最新的 `origin/main` 切出。
- 存活超过一天的分支，每天开工时合并一次 main，冲突越早解越小。
- PR 开出后 main 有新合并时同步一次，重新跑对应验证再请求 review。

拉取 main 后按改动跟进本地环境：

- `package.json` 或 `requirements.txt` 变化后重新安装依赖。
- DB schema 或 `.env.example` 变化后运行 `npm run dev:reset`。
- 环境状态不确定时运行 `./scripts/smoke` 确认链路。

## 负责人

负责人分组对齐 [module-ownership.md](../architecture/module-ownership.md) 的 workflow 模块；模块边界、责任和连接点以该文件为准。分工意图：

- Redaction Capability API：一个主要负责人。
- Adapters：一个主要负责人。
- Redact Processing：一个主要负责人。
- Platform Core：一个主要负责人。
- 客户控制台 / 内部管理后台：一个主要负责人。
- 共享支撑（docs、scripts、CI）：共享负责人或轮值负责人。

具体人员排班通过项目管理、团队讨论或 GitHub review routing 处理；长期文档维护模块责任模型。

## 模块变更协议

每个 PR 声明一个主要 workflow 模块，模块清单与「负责人」一节一致；模块责任和连接点以 [module-ownership.md](../architecture/module-ownership.md) 为准。

- 事实源、同步项和验证入口按 [change-routing.md](../change-routing.md) 的变更归属检查；没有改动对应事实源时，在 PR 中说明原因。
- 最低测试证据按 [testing-strategy.md](./testing-strategy.md) 的 PR 证据表提供。

## 审查

合并前置：CI 全绿，Codex 评审意见全部 resolve；满足后作者自行合并。评审意见的写法约定见根 [AGENTS.md](../../AGENTS.md) 的 Review guidelines。

修复评审意见后，作者点 re-request review 把 PR 交还评审者，不依赖口头或群消息。

以下变更合并前需要对应负责人 review，当前手动请求；仓库升级付费 plan 后按本清单重建 CODEOWNERS 做自动路由：计费和额度、认证和 API Key、脱敏安全验证、adapter 清单、API contract、数据处理和模型供应商政策、部署供应商假设。

跨组件行为变化先更新接口契约和文档。实现 PR 引用对应的接口契约或产品文档。

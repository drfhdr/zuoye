# 0001 - Repo Structure

## Decision

结论见 ../decision-log.md（D003）。目标模块清单、责任和依赖方向以 [module-ownership.md](../../architecture/module-ownership.md) 为准。

## Context

团队准备把 `modeio-api-platform` 推到私有 GitHub 仓库，并开始三到四人并行开发。动工前需要先确定代码放置位置、模块归属、接口事实来源和协作骨架。

项目当前约束：

- Dify 是当前第一个 adapter 渠道，产品边界在 ModeIO API Platform。
- Adapters 只能调用 ModeIO API，不能嵌入内部引擎、计费逻辑、模型供应商凭证或策略执行逻辑。
- Redact 是文件脱敏任务，处理 DOCX、PDF、PPTX 和模型调用时可能较慢，需要独立 worker。
- 当前目标技术栈同时包含 TypeScript 和 Python，需要共享接口契约避免字段漂移。
- 早期主要风险是业务逻辑快速迭代，不是高并发。
- 中国大陆初始部署方案仍在收敛，`infra/` 过早创建会增加维护负担。

## Options

- Option A: 单仓库内按产品面拆分，使用 `apps/web`、`apps/api`、`adapters/`、`workers/`、`engines/`、`packages/contracts`。
- Option B: 早期直接拆成多个服务，例如 `services/billing`、`services/model-router`、`apps/admin`。
- Option C: adapters、API、引擎分别做多个仓库。

## Chosen Reason

选择 Option A。

原因：

- 符合当前已定技术栈：Next.js / Hono / Python worker / Python Dify adapter / OpenAPI。
- 符合 adapter 边界：adapter 保持 thin client，所有认证、计费、job、下载和审计都经过 ModeIO API。
- 支持早期分工：前端、API/计费、Redact worker/engine、Dify adapter 可以并行开发。
- 降低早期认知负担：代码模块清楚，但部署上只需要 `web`、`api`、`worker` 三个主要单元。
- 保留扩展路径：如果计费、模型路由或 admin 变复杂，可以从现有模块里拆出来。
- 避免过早基础设施工程：`infra/` 等中国大陆云厂商、CloudBase Run worker 模式和部署步骤稳定后再创建。

## Consequences

好处：

- 新成员能快速判断代码该放哪里。
- Adapters、API、worker 和引擎的调用方向清楚。
- `packages/contracts` 成为跨 TypeScript 和 Python 的接口事实来源。
- `scripts/` 和 `.github/` 给本地开发、验证和 GitHub 协作留出固定位置。

限制：

- 早期不会有独立 `apps/admin`，管理平台放在 `apps/web` 的 `/admin`。
- 早期不会有独立 billing service，计费逻辑先在 `apps/api` 内按模块组织。
- 早期不会有独立 model-router service，模型供应商适配先放在 Redact Engine 边界后。
- 基础设施代码暂缓，部署步骤会先写在文档或脚本里。

## Follow-up

以下条件出现时可以重新打开本决定：

- `apps/web` 的 `/admin` 权限、审计或部署需求明显不同于用户控制台。
- 计费账本复杂到需要独立服务边界。
- 模型供应商路由需要服务级隔离、独立扩缩容或独立合规审计。
- 中国大陆云部署方案稳定，需要正式引入 `infra/`。
- OpenAPI 生成客户端稳定，需要新增 `packages/modeio-client`。

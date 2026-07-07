# ModeIO API Platform

ModeIO API Platform 是 ModeIO 的私有 API 平台。平台先提供 Redaction 能力：外部调用方提交文本或受支持文档，ModeIO 创建 Redaction job，内部选择合适的文档 pipeline 和 engine/runtime，返回不可逆脱敏输出，并记录认证、用量、额度和审计事实。

Dify、扣子、MCP、skills、SDK 和客户自研代码都是 adapters。产品语义归 ModeIO API Platform；adapters 按同一个 ModeIO API contract 提交任务、轮询状态和获取输出。

## 仓库定位

| 维度 | 内容 |
|---|---|
| 产品 | 私有商业 API 平台，先服务中国大陆客户。 |
| 当前能力 | Redaction。未来隐私能力不提前 scaffold。 |
| Public API | `/v1/redactions` 创建、轮询和下载 Redaction job。 |
| Adapters | Dify、扣子、MCP、skills、SDK 等按同一 API contract 接入。 |
| 平台核心 | 认证、API Key、job、policy、usage、ledger、审计元数据和 internal API projection。 |
| 处理链路 | Worker 领取 Redaction job，内部 Redact engine/runtime 处理内容。 |
| Web | `apps/web` 同时承载客户控制台 `/console` 和内部管理后台 `/admin`。 |

## 目录地图

| 路径 | 角色 |
|---|---|
| `apps/api` | Public API、客户控制台 API、内部管理后台 API、auth、job、storage、usage 和 ledger writes。 |
| `workers/redact` | 领取 Redact job，读取 input object，调用 engine，写入终态。 |
| `engines/redact` | 内部文档脱敏引擎边界。 |
| `adapters/dify-redact` | Dify channel adapter：create、poll、download 和 Dify 输出包装。 |
| `apps/web` | Next.js 客户控制台和内部管理后台 web app。 |
| `packages/contracts` | Public OpenAPI、Console/Admin internal OpenAPI 和内部 API-worker-engine schema。 |
| `scripts` | 本地启动、检查、seed、smoke 和辅助脚本。 |
| `.github` | PR 与 issue 模板和 CI。 |
| `.agents/skills` | 项目级 agent skills，接入方式见 [docs/delivery/local-dev.md](./docs/delivery/local-dev.md)。 |
| `docs` | 产品、架构、契约、设计、安全、交付和决策文档。 |

## 文档入口

| 入口 | 用途 |
|---|---|
| [docs/change-routing.md](./docs/change-routing.md) | 变更归属、同步事实源和验证入口。 |
| [docs/documentation-model.md](./docs/documentation-model.md) | 文档目的、更新模式和追溯规则。 |
| [docs/current-state.md](./docs/current-state.md) | 当前运行时、脚本、页面、adapter、worker 和 engine 状态。 |
| [AGENTS.md](./AGENTS.md) | Agent 工作顺序、更新规则和硬规则入口。 |

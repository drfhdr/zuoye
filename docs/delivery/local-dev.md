# 本地开发环境

本页维护技术栈构成、本地环境架构、开发脚本语义、agent skills 接入和已知环境问题。依赖版本以 `package.json`、`package-lock.json` 和 `requirements.txt` 为事实源；环境变量见 [env-config.md](../designs/env-config.md)；线上部署形态见 [deployment-and-providers.md](../architecture/deployment-and-providers.md)。

## 技术栈

| 运行单元 | 技术 | 版本口径 |
|---|---|---|
| `apps/api` | Node.js + Hono + Drizzle + postgres.js；启动时把 `packages/contracts/openapi.yaml` 编译进 ajv | Node 22（CI 口径） |
| `apps/web` | Next.js + React | 同上 |
| `workers/redact`、`engines/redact` | Python + psycopg + boto3 + jsonschema | Python 3.12 到 3.13，`scripts/bootstrap` 校验区间并优先选用 `python3.12`；上限来自依赖链中 tiktoken 的预编译包覆盖 |
| `adapters/dify-redact` | Python 薄客户端，import 白名单由 `scripts/check-python.py` 约束 | 同上 |
| 数据库 | Postgres 16（Docker），同时承载 worker 队列（job 表 + SKIP LOCKED） | `docker-compose.yml` |
| 对象存储 | MinIO（Docker），走 S3 兼容 API 与线上 COS 同构 | `docker-compose.yml` |
| 契约 | `packages/contracts`：public OpenAPI、internal OpenAPI、内部 JSON Schema | [api-overview.md](../contracts/api-overview.md) |

技术栈与平台选型是已锁定决策（[decision-log.md](../records/decision-log.md) D019、D023）；选型变化先追加决策条目，再同步本页。

## 本地架构

Docker 负责依赖服务，应用进程本机运行：

- `docker compose` 只跑 Postgres、MinIO 和 `minio-init`（创建私有 bucket 并校验私有性）。
- API、worker 和 web 以本机进程运行，承载热重载、断点调试和直接可读的日志。
- Postgres 数据持久化在 `.docker-data/`（已 gitignore）；MinIO 数据在 Docker named volume `minio-data`——macOS bind mount 会触发 MinIO 的文件系统死锁问题，见下方已知环境问题。两者都跨 `./scripts/dev` 重启保留。
- 本地 MinIO 与线上 COS 共用同一套 S3 兼容存储代码，本地验证结果可迁移到线上。

## 脚本语义

| 命令 | 语义 |
|---|---|
| `./scripts/bootstrap` | 首次准备：校验 Docker/npm/Python（版本区间，含既有 `.venv` 的解释器）、生成 `.env`、安装 Node 和 Python 依赖、启动依赖服务、重建 schema、跑 `npm run check`。 |
| `./scripts/dev` | 启动 Postgres、MinIO、API 和 worker；web 用 `npm run web:dev` 单独启动。 |
| `npm run db:migrate` | 应用 `apps/api/src/db/migrations/` 并维护基础开发数据（`tnt_dev`、`acct_dev`、`key_dev`）。 |
| `npm run dev:reset` | 非 live 环境重建 `app` schema、重种开发账号，并清空对象存储 `redactions/` 前缀；schema 变化后先跑它。 |
| `npm run dev:seed` | 经真实 Redact API 生成 9 个 demo job，并用 dev-only psql 补终态多样性：failed 直写状态与错误摘要、expired 拨过期时间后等维护循环真实翻转（与 smoke 同机制）、日期回拨铺满近一周。 |
| `./scripts/smoke` | Redact 主链路端到端验证，运行前后 reset；静态检查由 `npm run check` 单独承担，覆盖清单见 [testing-strategy.md](./testing-strategy.md)。 |

## Agent skills

`.agents/skills/` 承载项目级 agent skills，随仓库分发。一个 skill 一个目录，目录内提供 `SKILL.md`，frontmatter 必须包含 `name` 和 `description`，`name` 与目录名一致。目录布局遵循 agent skills 开放标准（agentskills.io）。

| 工具 | 接入方式 |
|---|---|
| Codex、Cursor、OpenCode | 原生发现 `.agents/skills/`，无需配置。 |
| Claude Code | 从 `.claude/skills` 发现 skills；本地执行 `ln -s ../.agents/skills .claude/skills` 建立链接。 |
| Hermes Agent | 无项目级发现；在 `~/.hermes` 下的 `config.yaml` 里向 `skills.external_dirs` 追加本仓库 `.agents/skills` 的绝对路径。 |

仓库不追踪 skills symlink：`.claude/skills`、`.cursor/skills` 和 `.opencode/skills` 已列入 `.gitignore`。Windows 上 git 检出 symlink 默认落成普通文本文件，提交会破坏链接；本地链接由开发者自行创建，Windows 创建 symlink 需要开发者模式并设置 `git config core.symlinks true`。

## 已知环境问题

- MinIO 数据目录必须使用 named volume：macOS Docker Desktop 的 bind mount（virtiofs/gRPC-FUSE）会让 MinIO 的 `xl.meta` 操作报 `InternalError (resource deadlock avoided)`，重启只是临时缓解。`docker-compose.yml` 已固定 named volume；若该错误仍出现，`docker compose down` 后 `docker volume rm modeio-api-platform_minio-data` 再跑 `./scripts/dev` 重建（本地对象数据可丢弃，`npm run dev:seed` 重造）。
- 旧 `.env` 缺新增变量时 API 启动即失败并点名缺失变量；对照 `.env.example` 补齐，变量语义见 [env-config.md](../designs/env-config.md)。
- `API_PORT` 未设置时从 `API_PUBLIC_BASE_URL` 推导；部署平台公网端口与容器端口不一致时必须显式设置。

# 环境与配置

各可部署单元的环境变量映射如下。机器事实源是 `.env.example`、各模块配置加载代码和部署平台配置。

平台选型见 [deployment-and-providers.md](../architecture/deployment-and-providers.md)；密钥处理规则见 [data-handling.md](../security-compliance/data-handling.md)。

## 约定

- 命名用大写蛇形：`DATABASE_URL`、`OBJECT_STORAGE_BUCKET`。
- 环境标签用 `APP_ENV`，取值 `test` 或 `live`，与 API Key 的 env 段一致。
- secret（凭证、密钥、连接串）和非 secret（endpoint、bucket、region）分开管理。
- 供应商访问走适配层，业务逻辑不直接读取厂商专有配置。

## apps/api（Hono）

| 变量 | 用途 | secret | 必填 |
|---|---|---|---|
| `APP_ENV` | 运行环境标签 | 否 | 是 |
| `DATABASE_URL` | Postgres 连接串 | 是 | 是 |
| `OBJECT_STORAGE_ENDPOINT` | S3 兼容对象存储 endpoint | 否 | 是 |
| `OBJECT_STORAGE_REGION` | 对象存储区域 | 否 | 是 |
| `OBJECT_STORAGE_BUCKET` | 临时文件私有 bucket | 否 | 是 |
| `OBJECT_STORAGE_ACCESS_KEY_ID` | 对象存储访问密钥 ID | 是 | 是 |
| `OBJECT_STORAGE_SECRET_ACCESS_KEY` | 对象存储访问密钥 | 是 | 是 |
| `API_PUBLIC_BASE_URL` | 构造 API 下载 URL | 否 | 是 |
| `API_PORT` | API 监听端口；未设置时从 `API_PUBLIC_BASE_URL` 推导。部署平台公网端口与容器端口不一致时必须显式设置。 | 否 | 部署 |
| `DOWNLOAD_TOKEN_SECRET` | 下载 URL 签名密钥 | 是 | 是 |
| `MAINTENANCE_INTERVAL_SECONDS` | 维护循环间隔，默认 30 | 否 | 否 |
| `MODEIO_DEV_API_KEY` | 本地开发 seed API Key | 是 | 本地 |
| `BETTER_AUTH_SECRET` | 会话签名密钥 | 是 | 认证接入 |
| `BETTER_AUTH_TRUSTED_ORIGINS` | 允许发起认证请求的额外 Web origin，逗号分隔；例如 `https://console.example.com`。 | 否 | 部署 |
| `BETTER_AUTH_URL` | Better Auth 端点公开基地址；本地默认与 `API_PUBLIC_BASE_URL` 同源。 | 否 | 认证接入 |
| `EMAIL_PROVIDER_API_KEY` | 邮箱登录发送凭证 | 是 | 邮箱登录接入 |
| `EMAIL_FROM` | 发信地址 | 否 | 邮箱登录接入 |

## apps/web（Next.js）

| 变量 | 用途 | secret | 必填 |
|---|---|---|---|
| `MODEIO_WEB_API_BASE_URL` | Next.js server-side fetch 调用 `apps/api` 的地址 | 否 | 否 |
| `APP_ENV` | 运行环境标签 | 否 | 部署 |
| `BETTER_AUTH_URL` | Better Auth 端点公开基地址；本地默认与 `API_PUBLIC_BASE_URL` 同源。 | 否 | 认证接入 |

本地不设置 `MODEIO_WEB_API_BASE_URL` 时，web shell 默认请求 `http://localhost:8787`。
本地 API host 为 `localhost`、`127.0.0.1` 或 `::1` 时，Better Auth 默认信任 `http://localhost:3000` 到 `http://localhost:3003`；使用其他本地端口时，把对应 origin 写入 `BETTER_AUTH_TRUSTED_ORIGINS`。

`apps/web` 的调用入口是 `apps/api`，不直接连接 Postgres、对象存储、worker 或 engine。客户控制台和内部管理后台 session 边界见 [auth-api-key.md](./auth-api-key.md)、`../../packages/contracts/openapi.internal.yaml` 和 [console-api.md](../contracts/console-api.md)。

## workers/redact（Python）

运行时要求 Python 3.12 到 3.13，`scripts/bootstrap` 校验区间；上限来自依赖链中 tiktoken 的预编译包覆盖。

| 变量 | 用途 | secret | 必填 |
|---|---|---|---|
| `DATABASE_URL` | Postgres 连接串；领取和更新 job | 是 | 是 |
| `OBJECT_STORAGE_ENDPOINT` | S3 兼容对象存储 endpoint | 否 | 是 |
| `OBJECT_STORAGE_REGION` | 对象存储区域 | 否 | 是 |
| `OBJECT_STORAGE_BUCKET` | 临时文件 bucket | 否 | 是 |
| `OBJECT_STORAGE_ACCESS_KEY_ID` | 对象存储访问密钥 ID | 是 | 是 |
| `OBJECT_STORAGE_SECRET_ACCESS_KEY` | 对象存储访问密钥 | 是 | 是 |
| `REDACT_WORKER_ID` | worker 实例标识，默认 `redact-worker-<pid>` | 否 | 否 |
| `REDACT_WORKER_POLL_SECONDS` | 空轮询间隔秒数，默认 1 | 否 | 否 |
| `MODEL_PROVIDER_BASE_URL` | 模型供应商 API base URL | 否 | 模型接入 |
| `MODEL_PROVIDER_API_KEY` | 模型供应商凭证 | 是 | 模型接入 |

模型供应商配置由适配层读取。Redact 文本和 Markdown 任务启用 `person_name`、`address` 或 `org` 时调用模型供应商；未启用语义类别的任务不读取供应商凭证。Redact runtime 状态见 [current-state.md](../current-state.md)。

worker 写入范围是 job 行，不写用量或账本；边界见 [invariants.md](../architecture/invariants.md) 和 [0004-worker-data-boundary.md](../records/decision-notes/0004-worker-data-boundary.md)。

## 本地运行

本地环境构成和脚本语义见 [local-dev.md](../delivery/local-dev.md)。本地 MinIO 通过 S3 兼容 API 对齐线上 COS，代码依赖 S3 兼容配置。

## 相关文档

- [deployment-and-providers.md](../architecture/deployment-and-providers.md)
- [0003-initial-platform-and-auth.md](../records/decision-notes/0003-initial-platform-and-auth.md)
- [auth-api-key.md](./auth-api-key.md)
- [data-model.md](./data-model.md)
- [data-handling.md](../security-compliance/data-handling.md)

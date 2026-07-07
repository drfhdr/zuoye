# 客户控制台和内部管理后台 API 契约

本页记录当前 `apps/web` 调用 `apps/api` 的 internal API 语义。字段、查询参数、response projection 和错误形状以 `../../packages/contracts/openapi.internal.yaml` 为机器事实源。

支付、手动额度发放、审计日志和高级筛选等到 DB、route、页面和测试证据落地后再进入 internal OpenAPI。

## 边界

- `/console/*` 给登录客户使用，使用 session，不接受 API Key。
- `/admin/*` 给 ModeIO 内部人员使用，使用 session 加 staff guard，不接受 API Key。
- 会话机制由 `apps/api` 内的 Better Auth 承载；本地开发无 session 时允许 dev fallback，公网部署不回退。
- `/v1/*` 给外部集成使用，使用 API Key，不接受 session。
- `apps/web` 的调用入口是 `apps/api`，不直连 Postgres、对象存储、worker 或 engine。
- Response 不返回 `key_hash`、对象存储 key、worker lock、生产客户原始内容、完整 API Key、完整 prompt 或完整模型响应。
- 余额、扣费、退款和后续手动发放都必须经过 Platform Core 的账本写入函数。

## 当前端点

客户控制台：

- `GET /console/overview`
- `GET /console/api-keys`
- `POST /console/api-keys`
- `POST /console/api-keys/{api_key_id}/disable`
- `GET /console/redaction-jobs`
- `GET /console/redaction-jobs/{job_id}`
- `GET /console/usage`
- `GET /console/usage/summary`
- `GET /console/ledger`
- `GET /console/integrations/dify-redact`

内部管理后台：

- `GET /admin/overview`
- `GET /admin/accounts`
- `GET /admin/accounts/{account_id}`
- `GET /admin/api-keys`
- `GET /admin/redaction-jobs`
- `GET /admin/redaction-jobs/{job_id}`
- `GET /admin/usage`
- `GET /admin/usage/summary`
- `GET /admin/ledger`

## 列表

列表 endpoint 返回 `items` 和 `next_cursor`；`/console/usage/summary` 和 `/admin/usage/summary` 是聚合对象，不套列表信封。当前支持 `limit` 和 internal OpenAPI 中列出的少量过滤参数。

`/console/redaction-jobs` 和 `/admin/redaction-jobs` 支持 cursor pagination：请求可带 `cursor`，响应在有下一页时返回新的 opaque `next_cursor`，没有下一页时返回 `null`。排序固定为 `created_at DESC, job_id DESC`，cursor 边界沿用同一排序，避免同一创建时间下翻页重复或遗漏。非法 cursor 返回 `400 application/problem+json`，错误码为 `INVALID_CURSOR`。

尚未支持分页的列表仍返回 `next_cursor: null`，不接受 request `cursor`。

`/console/usage`、`/console/usage/summary`、`/console/ledger`、`/admin/usage` 和 `/admin/ledger` 支持 `since` / `until` 日期范围参数。参数格式是 `YYYY-MM-DD`，按 UTC 日界解释；`since` 含当天起点，`until` 含当天整日。参数非法或 `since > until` 时返回 `INVALID_DATE_RANGE` problem response；`/console/usage/summary` 的筛选范围最长 366 天，超出返回同一错误码。`/admin/usage/summary` 只接受 `days` 参数。admin 侧提供参数能力，页面筛选器当前只在 console usage 和 ledger 页面落地。

`/admin/*` 的列表 item 附带 account/API Key 归属投影（`AdminAccountProjection`、`AdminAccountApiKeyProjection`），包括 `/admin/api-keys`。

## 响应模型

| Model | 数据来源 | 说明 |
|---|---|---|
| `ConsoleApiKey` | `api_key` | 不包含 `secret` 或 `key_hash`。 |
| `ConsoleRedactionJobSummary` | `redaction_job` | 不包含 object storage key。 |
| `ConsoleRedactionJobDetail` | `redaction_job` | Summary 加 warnings、error 和 `redaction_style`。 |
| `ConsoleUsageRecord` | `usage_record` | Console 隐藏 account/API Key 字段，Admin 可见。 |
| `ConsoleUsageSummary` | `usage_record` 聚合 | UTC 日界按日聚合，日期轴连续补零，长度恒等于 `range.days`；默认近 30 天，console 传 `since` / `until` 后按筛选范围返回；console 按当前账户聚合，admin 按全部账户聚合。 |
| `ConsoleCreditLedgerEntry` | `credit_ledger_entry` | Console 隐藏 account 字段，Admin 可见。 |
| `AdminAccountSummary` | `account` | 包含账户、租户、owner、状态、余额和创建时间。 |

## 维护规则

- 先改 `../../packages/contracts/openapi.internal.yaml`，再改 `apps/api` route 或 `apps/web` client。
- 新增 write/payment/audit 端点前，先落 DB、route、页面和测试证据。
- Usage 和 ledger 是 internal projection，不进入 public OpenAPI。

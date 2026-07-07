# 数据模型

本页记录核心实体、数据来源和存储位置。数据库字段、索引和约束以 `apps/api/src/db/migrations/` 与 `apps/api/src/db/schema.ts` 为准；外部 response 字段以 `../../packages/contracts/openapi.yaml` 为准。

## 事实归属

| 内容 | 事实来源 |
|---|---|
| 数据库表、字段、索引、唯一约束 | `apps/api/src/db/migrations/`、`apps/api/src/db/schema.ts` |
| Public API 字段、枚举、错误形状 | `../../packages/contracts/openapi.yaml` |
| 客户控制台和内部管理后台 response 投影 | `../../packages/contracts/openapi.internal.yaml`、[console-api.md](../contracts/console-api.md) |
| API、worker 和 engine 内部共享形状 | `../../packages/contracts/schemas/internal/` |
| 用量和额度账本写入规则 | [billing-credit-ledger.md](./billing-credit-ledger.md) |

## 实体关系

```text
认证层（Better Auth，app schema 内，表名前缀 auth_）
  auth_user, auth_session, auth_account, auth_verification
     |
     | account.owner_user_id -> auth_user.id
     v
领域层（ModeIO app data）
  tenant ── account ── api_key
    |          |
    |          ├── redaction_job
    |          ├── redaction_create_idempotency
    |          ├── usage_record
    |          └── credit_ledger_entry
```

`tenant` 是内部数据隔离根。`account` 是用户可见的计费空间。业务行同时携带 `tenant_id` 和 `account_id`：前者回答“数据属于哪个隔离分区”，后者回答“记到谁的账上”。

当前 schema 是一账户一租户的简化模型：`account.tenant_id` 和 `account.owner_user_id` 有唯一约束。后续如果支持组织、多个账户共享租户或更复杂权限，需要先更新数据模型和迁移。

认证库拥有身份和会话表。领域表只引用 `auth_user.id`，不把认证库内部结构当业务模型。`auth_user.staff` 是 ModeIO 扩展字段，用于内部管理后台访问控制，默认 false。

## 数据去向

| 数据 | 去向 | 用途 |
|---|---|---|
| 用户、session、登录凭证 | Postgres `app.auth_*` tables | 身份和会话认证；`staff` 布尔字段标记内部人员。 |
| account、tenant、API Key metadata/hash | Postgres | 账户归属、租户隔离、API Key 校验和列表展示。 |
| API Key secret | 不持久化 | 创建时返回一次，服务端保存 hash 和 prefix。 |
| Redact job 状态和元数据 | Postgres | adapter 轮询、worker 领取、客户控制台和内部管理后台历史和审计。 |
| Effective policy snapshot | Postgres `redaction_job` | 记录每个 job 实际使用的策略来源、版本、类别和自定义词条，用于审计和复现。 |
| Request metadata | Postgres `redaction_job` | 保存调用方传入的 `external_id`、`source` 等追踪信息；不决定行为。 |
| Redact create 幂等键和请求指纹 hash | Postgres | 网络重试返回同一 job，冲突请求返回幂等错误。 |
| 原始输入文件或文本字节 | 对象存储短期对象 | worker 处理输入；Postgres 保存 object key 和 metadata。 |
| 脱敏后输出字节 | 对象存储短期对象 | 下载窗口内返回给 adapter 或外部客户端。 |
| UsageRecord | Postgres | 可计量操作事实。 |
| CreditLedgerEntry | Postgres | 余额变化事实；追加写。 |
| 模型调用摘要 | Postgres 或日志 | provider、version、latency、status、trace metadata。 |
| 原始提取文本、完整模型 prompt/response、可恢复映射表 | 不持久化 | 隐私和安全边界。 |

## 核心原则

- 每条业务数据带 `tenant_id`，所有业务查询按租户过滤。
- `account.credit_balance` 是可重建快照；余额事实源是 `credit_ledger_entry`。
- `credit_ledger_entry` 采用追加写；修正通过新行表达。
- 额度使用整数；`credit_balance`、`delta_credits` 和 `balance_after` 使用 `bigint`。
- `redaction_job.settled_at` 标记结算完成；维护循环按 `settled_at IS NULL` 领取未结算终态 job（见 [api-gateway-job-flow.md](./api-gateway-job-flow.md)）。
- console/admin 列表查询按 `(account_id, created_at)` 建索引；admin 全域 usage summary 按 `created_at` 建索引。
- 过期的幂等记录由维护循环删除。
- 部署环境存在之前，schema 变更直接修改 `0001_initial.sql`，改后执行 `npm run dev:reset`；首次部署后改为追加迁移文件。
- 对外和跨模块 ID 使用带前缀的不透明字符串，例如 `acct_`、`tnt_`、`key_`、`req_`、`redact_job_`、`idem_`、`usage_`、`ledger_`。
- API Key 保存 hash 和 prefix，不保存完整 secret。
- 文件字节放对象存储，数据库保存 object key 和必要 metadata。
- 客户控制台和内部管理后台依赖 `apps/api` 聚合 response，不直接依赖数据库表。

## 幂等与唯一性

Redact create 幂等是请求级事实，独立于 job 本身。`redaction_create_idempotency` 把 account、API Key、method、path、client key 和请求指纹绑定到 job。

用量与账本幂等由来源唯一性保证：

- `UsageRecord` 按 product、operation、job 唯一。
- `CreditLedgerEntry` 使用稳定 `idempotency_key`。

这些约束让客户端重试和 worker 重试不会重复创建业务事实。

## 相关文档

- [api-gateway-job-flow.md](./api-gateway-job-flow.md)
- [billing-credit-ledger.md](./billing-credit-ledger.md)
- [auth-api-key.md](./auth-api-key.md)
- `../../packages/contracts/openapi.internal.yaml`
- [console-api.md](../contracts/console-api.md)
- [invariants.md](../architecture/invariants.md)
- [data-handling.md](../security-compliance/data-handling.md)

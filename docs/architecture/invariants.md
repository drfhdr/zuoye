# 架构不变量

这些规则用来保护模块边界，避免早期代码互相穿透。

## 核心规则

所有产品面都经过 `apps/api`。Adapters、web 页面、worker、engine、脚本和未来的 UI shell 都不能绕过 API 边界去访问另一个模块的内部数据或业务逻辑。

## 规则

1. Adapters 只调用 ModeIO API，不直接调用 `engines/`、数据库或对象存储。
2. Adapters 不得嵌入内部引擎、计费逻辑、模型供应商凭证或内部策略逻辑。
3. Redact 输出必须不可逆：遮盖须真正移除原文，保留可提取原文的视觉覆盖不可接受。细节见 [redaction-output-rules.md](../security-compliance/redaction-output-rules.md)。
4. 客户原始文件默认不长期保存。生命周期见 [data-handling.md](../security-compliance/data-handling.md)。
5. 计费写入唯一入口：`UsageRecord` 和 `CreditLedgerEntry` 仅由 `apps/api` 写入；`workers/redact` 只写 job 终态（状态、输出元数据、锁），不写用量或账本。理由见 [0004-worker-data-boundary.md](../records/decision-notes/0004-worker-data-boundary.md)。
6. 客户控制台和内部管理后台只通过 `apps/api` 读写，不直接访问 Postgres、对象存储或 worker；不绕过额度账本改余额；不展示完整 API Key 或生产客户原始文件。
7. `/v1/*` 外部 API 用 API Key 守卫，客户控制台和内部管理后台用 session 守卫，两类路由不共用一套认证。机制见 [auth-api-key.md](../designs/auth-api-key.md)。
8. 外部可见字段、枚举、错误形状、大小限制和状态规则只在 [openapi.yaml](../../packages/contracts/openapi.yaml) 定义，任何模块不得私改。
9. 客户控制台和内部管理后台 HTTP response shape 只在 [openapi.internal.yaml](../../packages/contracts/openapi.internal.yaml) 定义，页面和 route 不得各自私改。

## 允许的依赖方向

```text
adapters -> apps/api
apps/web -> apps/api
apps/api -> job / ledger / storage
workers -> engines
packages/contracts -> adapters / apps / workers / engines / tests
scripts -> apps / adapters / workers / packages
.github -> docs/delivery
```

## 边界检查

- Adapters 不得直接调用 `engines/`。
- `apps/web` 不绕过 `apps/api` 创建任务、改额度或读内部存储。
- 客户控制台和内部管理后台不绕过额度账本直接修改余额。
- `engines/` 不处理 API Key、账户、支付或控制台页面。
- `workers/` 不定义用户可见计费规则，不写 `UsageRecord` 或 `CreditLedgerEntry`。
- `workers/` 调用 `engines/` 只能经过 Redaction engine request/result contract。
- `scripts/` 不承载产品业务逻辑。

模块责任和连接点见 [module-ownership.md](./module-ownership.md)。决策理由放在 `../records/decision-notes/`。

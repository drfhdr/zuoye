# 认证与 API Key

ModeIO 有两种认证方式：客户控制台和内部管理后台的 session 认证，以及 `/v1/*` 的 API Key 认证。本页是认证链路的机制事实来源，覆盖 API Key 生成、存储、校验、生命周期和安全不变量。

## 事实源

- `../../packages/contracts/openapi.yaml` 的 `bearerAuth` 是 API Key 的线上契约（HTTP Bearer）。
- `api_key` 实体字段以 [data-model.md](./data-model.md) 为准；字段清单由数据模型文档维护。
- 用户和会话表由 Better Auth 拥有，见 [data-model.md](./data-model.md) 的认证层说明。

## 范围

覆盖范围：

- 会话认证和 API Key 认证两种模式的边界；
- API Key 格式、生成、存储和展示；
- API Key 校验流程和生命周期；
- 认证相关的安全不变量。

外部边界：

- 认证库内部实现；
- `api_key` 等实体字段（见 [data-model.md](./data-model.md)）；
- 额度和配额扣费规则（见 [billing-credit-ledger.md](./billing-credit-ledger.md)）；
- 具体限流算法。

## 认证模式

系统分为两种认证方式，凭证、路由和守卫互相独立。

| 维度 | 会话认证 | API Key 认证 |
|---|---|---|
| 面向 | 登录 客户控制台和内部管理后台的人 | 调用 `/v1/*` 的机器（adapters、外部客户端） |
| 凭证 | 认证库 session | `Authorization: Bearer mk_…` |
| 归属 | Better Auth，不重造 | ModeIO API Key 机制 |
| 入口 | 客户控制台 API、内部管理后台 API | 公开 API `/v1/*` |

同一个 `apps/api` 同时承载三组路由、三种守卫：

- 公开 API（`/v1/*`）：API Key 守卫。
- 客户控制台 API：session 守卫。
- 内部管理后台 API：session 守卫加 `staff_role` 检查。

三组守卫互相独立，不能用一套认证覆盖全部路由。

## 设计原则

1. 两种模式彻底分离：不同凭证、不同守卫、不同路由组。
2. 用户认证由认证库负责；ModeIO 负责“注册建 account+tenant 的桥”和 API Key 系统。
3. API Key 是高熵密钥，不是密码：用 SHA-256 加确定性查找，不用 bcrypt / argon2。
4. 认证产物聚焦身份，授权和配额在下游：认证产物只有 `{account_id, tenant_id, api_key_id}`。
5. 默认最小暴露：完整 Key 创建时展示一次，内部管理后台看前缀，日志记录 id，强制 TLS。
6. API Key 权限以账户级权限起步；生命周期由 `status` 管控。

## 模式 A：会话认证

会话认证面向 客户控制台和内部管理后台的人类用户，主要交给 Better Auth（D019）。本系统补三个缺口。

### 集成形态

- Better Auth 运行在 `apps/api` 进程内，认证端点挂载于 `/auth/*`；apps/api 保持唯一部署单元和唯一 session 校验方。
- 认证表使用 `auth_` 前缀（`auth_user`、`auth_session`、`auth_account`、`auth_verification`），与领域表同库同 schema。前缀是必须的：Better Auth 默认表名含 `account`（指第三方登录关联），与领域表 `app.account`（计费空间）冲突。
- v1 启用邮箱 + 密码登录，开放自助注册；手机号 + 短信验证码作为后续叠加（依赖短信服务接入与签名审核周期）。
- session cookie 的属性与 CSRF 防护由认证库承担；`apps/web` 服务端转发 cookie 的挂点在 `apps/web/src/api-client/http.ts`。

### 注册桥

用户注册时，认证库创建 `auth.user`；同一流程内必须创建领域行 `app.tenant` 和 `app.account`（`owner_user_id = user.id`，当前产品口径为一人一账户）。这是认证层和领域层的接缝，对应 D012 的“注册时创建账户”和“从第一天租户化”。

实现挂在认证库的注册 hook：注册成功即创建 tenant 和 account，创建失败则删除刚建的 user 并让注册整体失败，不允许出现有 user 无 account 的状态。

新账户初始额度为 0，客户控制台提示联系 ModeIO 获取额度；首发充值路径是 admin 手动发放加线下收款（D037），试用额度策略随计费方案另定。

### 会话到 apps/api

客户控制台和内部管理后台的真实 API 路径固定在 `apps/api` 的 `/console/*` 和 `/admin/*`。`apps/api` 是最终 session 校验方和权限守卫方。

产品使用 Better Auth session cookie。`apps/web` 可以让浏览器直接请求 `apps/api`，也可以通过 Next.js server-side wrapper 转发请求；无论哪种方式，都必须把原始 session cookie 传给 `apps/api`。`apps/web` 不把 session 换成 API Key，不在前端保存内部 admin token。

部署上要求 web / api 使用能共享 session cookie 的同站点配置，或由 server-side wrapper 转发 cookie。`apps/api` 通过 Better Auth 的 session 存储校验用户，再把 session 解析成 `{user_id, account_id, tenant_id}`。

边界规则现在就固定：客户控制台和内部管理后台路由由 session 校验，不接受 API Key；`/v1/*` 由 API Key 校验，不接受 session。客户控制台和内部管理后台端点、分页和 response shape 见 `../../packages/contracts/openapi.internal.yaml` 和 [console-api.md](../contracts/console-api.md)。

### 内部管理后台访问

`/admin` 等于 session 认证加 staff 检查：`auth_user` 上一个 `staff` 布尔字段（认证库的扩展字段，默认 false），admin 守卫校验它。v1 的授予方式是 owner 执行 `scripts/` 内的授予脚本；不引入认证库的 admin 插件——只需要一个布尔，角色体系被 D011 排除。审计中的操作者以 `user.id` 表示。

### dev 守卫兜底

守卫的判定顺序：先查真实 session（任何环境）；查不到、环境非 live 且 API 公网地址的主机名为本地（localhost、127.0.0.1、::1）时，落回 dev session（固定 `acct_dev`，admin 以 `X-ModeIO-Dev-Staff` 头判定）。

主机名条件是硬性的：staging 等公网可达的非 live 部署不兜底，否则任何能访问 staging 的人无凭证即获得 dev 账户身份。staging 上的链路验证方式（种子用户或专用凭证）由部署方案定义。本地开发与 smoke 保持零摩擦，本地同时可以验证真实登录。

## 模式 B：API Key 认证

API Key 面向机器调用 `/v1/*`。

### 格式

```text
mk_<env>_<pubid>_<secret>
例：mk_live_8fK2aB9c_3xR7zQ1m4nP8wL6vT0sD5gH2jK9bC4f
```

- `mk`：品牌前缀。
- `<env>`：`live` 或 `test`，用于区分生产和测试 Key，避免误用。
- `<pubid>`：短公开 id（约 8 到 10 字符），写入 `key_prefix`，用于列表展示和客服排查。
- `<secret>`：高熵随机串，只存它参与的哈希，绝不落库。

展示形态为 `mk_live_8fK2aB9c…`，前缀可见，secret 不再出现。

### 存储

`api_key` 表的两个字段（见 [data-model.md](./data-model.md)）在本机制中的用途：

- `key_hash`：完整 Key 的 SHA-256，唯一索引，既是查找键也是校验键。
- `key_prefix`：`mk_<env>_<pubid>`，唯一索引，仅用于展示和客服排查，不进热路径校验。

API Key 用 SHA-256，密码用 bcrypt / argon2，两者不能混：

- 密码是低熵、人选的，必须慢哈希加盐，抵御暴力破解。
- API Key 是高熵机器随机串，暴力破解不可行，因此用快、确定性的 SHA-256，才能按哈希索引并 O(1) 查找。
- 如果对 API Key 用 bcrypt（带随机盐），就无法按哈希查找，每次校验要全表扫描比对，校验成本不可接受。

### 生命周期

| 阶段 | 行为 |
|---|---|
| 创建 | 客户控制台用户自助创建并填 `name`。服务端生成，完整 Key 仅在创建响应返回一次，存 `key_prefix` 和 `key_hash`。 |
| 校验 | 热路径，每个 `/v1` 请求执行，见下文。 |
| 停用 | `status` 置 `disabled`，软删除，保留用量和审计归属。停用后校验失败。 |
| 轮换 | 创建新 Key，再停用旧 Key。 |
| 最近使用 | 校验成功后异步、限流更新 `last_used_at`，不每请求同步写。 |

Key 有效性由 `status` 控制。`api_key.expires_at` 是扩展字段。Key 只能由客户控制台用户给自己账户创建；内部管理后台不替客户创建 Key（见 [admin-console.md](../product/admin-console.md)）。

### 校验流程

```text
1. 取 Authorization: Bearer <key>；缺失或格式错 -> 401 UNAUTHORIZED
2. h = SHA-256(<key>)
3. 按 key_hash = h 查 api_key
4. 查不到 -> 401 UNAUTHORIZED
5. status != active -> 401 UNAUTHORIZED（已停用）
6. 载入 account 和 tenant；account.status != active -> 403（账户被停）
7. 把 {account_id, tenant_id, api_key_id} 挂到请求上下文
8. 异步更新 last_used_at
   （认证结束）
9. 下游独立阶段：限流检查、额度和配额检查
```

第 7 步的产物是认证层的全部职责。限流（第 9 步）和额度检查（见 [billing-credit-ledger.md](./billing-credit-ledger.md)）是认证之后的独立阶段，不与认证耦合。这与 [api-gateway-job-flow.md](./api-gateway-job-flow.md) 的创建任务步骤一致。

### 限流

[console.md](../product/console.md) 要求频率限制。限流定位是粗粒度防滥用：

- 限流挂在 `api_key_id`（和按需的 account）上；
- 实现取最简，例如单实例内存计数或轻量 Postgres 计数器；
- 多实例部署时，限流策略需要与部署形态保持一致。

## 安全不变量

- 不存原始 Key，只存 `key_hash` 和 `key_prefix`（见 [data-handling.md](../security-compliance/data-handling.md)）。
- 日志不出现原始 Key，用 `api_key_id` 或 `key_prefix`。
- 完整 Key 只在创建响应出现一次（见 [console.md](../product/console.md)）。
- 内部管理后台只看前缀和元数据，不看完整 Key（见 [admin-console.md](../product/admin-console.md)）。
- API Key 用 SHA-256，密码用 bcrypt / argon2，不混用。
- 比较走哈希等值，没有基于 secret 的提前返回分支。
- 仅 TLS。Key 在 Authorization 头，必须 HTTPS。
- 一个 Key 等于账户级权限。

## 关键设计决定

| 决定 | 理由 |
|---|---|
| 两种认证模式分离、三组守卫 | 人和机器的凭证、风险、生命周期都不同；一套认证覆盖全部路由会让 session 和 API Key 边界混乱。 |
| API Key 用 SHA-256 而非 bcrypt | Key 是高熵随机串，需要确定性哈希以便索引查找；bcrypt 的随机盐会让查找退化成全表扫描。 |
| `key_prefix` 公开、`secret` 只存哈希 | 客服可凭前缀排查而不泄露密钥；完整 Key 只在创建时出现一次。 |
| 认证产出身份，限流和额度在下游 | 让认证层职责单一，限流和计费可以独立演进和测试。 |
| 账户级 API Key 权限 | 控制台和 adapter 场景用账户级权限和 `status` 管控；scope 和 `expires_at` 是扩展字段。 |
| Better Auth 进程内挂载、认证表 `auth_` 前缀 | 单部署单元、同库同域 cookie；前缀避开与领域表 `app.account` 的命名冲突。 |
| staff 是 `auth_user` 上的布尔字段 | 只需要区分内部人员；角色体系被 D011 排除，admin 插件超出需要。 |
| dev 守卫降级为仅本地兜底 | 真实 session 优先；兜底要求非 live 且主机名为本地，公网可达的部署一律真实认证。 |
| 邮箱密码起步、开放注册、初始额度 0 | 零外部依赖先交付登录；滥用由"零额度 + 手动发放"挡住；短信与试用额度后置。 |

## 当前机制

- Key 等于账户级权限。
- Key 有效性由 `status` 控制。
- 轮换用新建 Key 加停用旧 Key 表达。
- 限流挂在 `api_key_id` 和按需的 account 上。

## 相关文档

- [data-model.md](./data-model.md)
- [api-gateway-job-flow.md](./api-gateway-job-flow.md)
- [billing-credit-ledger.md](./billing-credit-ledger.md)
- `../../packages/contracts/openapi.internal.yaml`
- [console-api.md](../contracts/console-api.md)
- [api-overview.md](../contracts/api-overview.md)
- [console.md](../product/console.md)
- [admin-console.md](../product/admin-console.md)
- [data-handling.md](../security-compliance/data-handling.md)

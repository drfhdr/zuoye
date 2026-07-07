# 0005 - API Key 认证边界和格式

## Decision

结论见 ../decision-log.md（D025）。两种认证不混用的硬规则在 ../../architecture/invariants.md，Key 格式、哈希存储和 scope/过期钩子等机制细节以 [auth-api-key.md](../../designs/auth-api-key.md) 为准。

## Context

API Key 会同时出现在 Dify adapter 配置、客户文档、客服排查和日志审计里。格式如果一直未定，会阻塞 客户控制台的创建页面、API 校验逻辑、文档示例和测试用例。

同时，客户控制台和内部管理后台的人类用户认证和外部 API 的机器认证风险不同、生命周期不同，不能混成一套守卫。

## Options

- Option A: 锁定 `mk_<env>_<pubid>_<secret>`，session 与 API Key 分离。
- Option B: 只使用一个无结构随机 token。
- Option C: 直接加入 scope、过期和轮换机制。

## Chosen Reason

选 Option A：

- `mk` 前缀方便客户和支持人员识别凭证类型。
- `env` 能降低测试 Key 和生产 Key 混用的风险。
- `pubid` 让客户控制台、内部管理后台、日志和客服排查能引用同一个可公开前缀，不暴露 secret。
- secret 用高熵随机串，配合 SHA-256 哈希可以按索引快速查找。
- 不引入 scope、过期和轮换，减少早期实现面；字段和格式保留扩展空间。

## Consequences

好处：

- 客户控制台/API/adapter/文档可以共用同一套 Key 格式和展示规则。
- API Key 校验路径简单，适合 `apps/api` 热路径。
- 日志和内部管理后台页面可以只展示 `key_prefix`，不接触原始 Key。

限制：

- 一个 Key 等于账户级权限，不能按产品或操作收窄权限。
- 没有强制过期策略，安全控制主要依赖停用、日志和客户自主管理。
- 以后加入 scope 或过期时，需要补 客户控制台页面和 API 校验规则。

## Follow-up

- 在 [auth-api-key.md](../../designs/auth-api-key.md) 维护认证机制细节。
- 在 [data-model.md](../../designs/data-model.md) 保持 `api_key` 字段和本决定一致。
- `apps/web` 和 `apps/api` 的 session 传递机制已在 [auth-api-key.md](../../designs/auth-api-key.md) 和 [console-api.md](../../contracts/console-api.md) 锁定。

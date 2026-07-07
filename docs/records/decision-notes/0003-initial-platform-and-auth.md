# 0003 - 初步平台选型与认证

## Decision

结论见 ../decision-log.md（D023，并收口 D019 的认证项和 D020 的托管项）。具体腾讯云产品、运行时和本地同构栈以 [deployment-and-providers.md](../../architecture/deployment-and-providers.md) 为准；环境键以 [env-config.md](../../designs/env-config.md) 为准。

## Context

云厂商、worker 运行模式、存储/数据库/日志/密钥产品此前是未决决策，挡住 [env-config.md](../../designs/env-config.md) 写具体版。技术栈（D019）已定 Postgres / Drizzle / Hono / Next.js / Python，需要落到一套具体腾讯云产品上，并尽量降低三到四人团队的认知负担。

认证库 D019 原写“Better Auth 或等价方案”，留了一个会被反复讨论的口子。中国大陆产品的登录方式（邮箱 / 手机号 / 微信）需要明确范围。

## Options

平台：

- Option A: 锁腾讯云最小栈（CloudBase Run + TencentDB + COS + CLS），Postgres 当队列，worker 常驻。
- Option B: 单台 CVM + docker-compose 跑全部，自管机器。
- Option C: 继续保留“参考方案”，不锁，等更晚再定。

认证：

- Option A: 锁 Better Auth，先开邮箱。
- Option B: 锁 Better Auth，同时开邮箱 + 手机号 + 微信。

## Chosen Reason

平台选 Option A：

- 满足“云产品少、托管、低 ops、本地线上同构”；CloudBase Run 一个平台承载三个服务，减少团队要学的东西。
- COS 走 S3 兼容 API，使本地 MinIO 与线上 COS 用同一套存储代码，不分叉。
- Postgres 当队列，避免引入 Redis 或消息队列；worker 常驻是因为轮询 job 表的进程不能缩到 0。
- 相比 Option B 的自管 CVM，托管服务减少打补丁和值守面，更适合处理敏感文档的合规姿态。

认证选只开邮箱（Option A）：

- Better Auth 已覆盖邮箱 OTP / 密码、手机号（自带 `phoneNumber` 插件，发送接腾讯云短信）、微信（内置社交 provider，网站应用扫码，2026-03 起内置）。
- 邮箱零外部账号依赖，立即能跑，B2B / 开发者客户控制台 够用。
- 手机号和微信的真正成本是短信签名审核、微信开放平台网站应用注册（营业执照 + 审核），与微信支付、支付宝、备案是同一批前置依赖，应一起办，不挡产品起步。

## Consequences

好处：

- [env-config.md](../../designs/env-config.md) 现在能写具体版（库、存储、密钥都定了）。
- 收掉三条曾反复阻塞讨论的部署决策：最终云厂商、CloudBase Run worker 运行模式、存储/数据库/日志/密钥产品。
- 初始本地与线上同构（docker-compose ≈ CloudBase Run，MinIO ≈ COS），调试与上线差异小。
- 认证范围明确，组员不再纠结 Better Auth 选型和登录方式。

限制与成本：

- worker 常驻容器有固定最低成本（最小实例 ≥ 1），不享受缩到 0。
- 锁腾讯云后，换厂商需要重做存储/数据库/日志适配；但供应商访问仍在窄适配层后面，业务逻辑不耦合。
- 手机号和微信登录等资质就绪后再接，产品起步阶段用户只能用邮箱登录。
- Better Auth 需 pin 到含微信 provider 的当前稳定版（≥ 2026-03 版本）。

## Follow-up

- 把具体键写入 [env-config.md](../../designs/env-config.md)。
- Pin Better Auth 版本并在依赖锁定时记录。
- 资质就绪后再开手机号（腾讯云短信签名/模板）和微信登录（开放平台网站应用），与支付商户开通和备案一起推进。
- CloudBase Run worker 的最小实例数、并发和锁续租细节在 worker 实现时调。

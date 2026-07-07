# 部署方案

系统从未部署。本页确定三个部署单元在 Tencent CloudBase 云托管上的部署形态、配置与密钥注入、staging 与 live 的环境策略、域名与备案路径、观测与备份最小集，以及后续实现卡的拆分。选型边界见 [deployment-and-providers.md](../architecture/deployment-and-providers.md)；本页承载机制与结论。

## 范围

覆盖范围：

- API、worker、web 三个部署单元在云托管的形态与伸缩配置；
- TencentDB PostgreSQL 与 COS 的连通、迁移执行路径；
- 环境变量与密钥的注入方式、云侧与 CI 侧的最小权限；
- staging 与 live 的隔离与命名；
- 域名、ICP 备案与默认域名的能力边界；
- 日志、告警、备份的 v1 最小集；
- 发布与回滚机制、实现卡拆分。

外部边界：

- 云资源开通、容器化实现与 staging 实测归实现卡；
- ICP 备案办理流程本身另卡跟踪；
- 多区域容灾、自动扩缩容策略不在 v1 范围。

## 事实源

- 环境变量与密钥契约以 [env-config.md](./env-config.md) 和 `.env.example` 为准。
- 供应商选型与部署对照图以 [deployment-and-providers.md](../architecture/deployment-and-providers.md) 为准。
- 实现状态以 [current-state.md](../current-state.md) 为准。
- 外部依据登记于 [source-index.md](../records/source-index.md) S017 到 S020。

## 设计

### 部署单元形态

| 单元 | 形态 | 伸缩配置 | 说明 |
|---|---|---|---|
| `apps/api` | 云托管服务，监听 HTTP 端口 | live 最小实例 1，staging 可缩零 | 维护循环（结算、过期转换、毒 job 判定）运行在 API 进程内，缩零即停摆，live 必须常驻；多实例并发执行维护循环由结算幂等保证安全 |
| `apps/web` | 云托管服务，Next.js standalone | staging 与 live 均可按量伸缩 | 无状态 |
| `workers/redact` | 云托管服务，补 `/health` HTTP 端口 | 最小与最大实例均为 1 | 见设计假设 A；engine 打进 worker 镜像 |

云托管服务必须监听 HTTP 端口，健康检查为端口探活，平台无 Job 型工作负载；对异步任务场景，官方建议最小实例不为零。worker 的轮询主循环与 `/health` 监听并存于同一进程。

### 数据层连通

- 云托管服务与 TencentDB PostgreSQL 置于同地域同 VPC；构建与部署阶段不可达内网数据库，只有运行时可达。
- TencentDB 公网地址仅用于运营排查，不承载业务流量。
- COS 经 S3 兼容 API 访问：endpoint `cos.<region>.myqcloud.com`，SigV4 签名，强制 virtual-hosted-style（2024 年后新建桶不支持 path-style）；Node 侧 AWS SDK 与 Python 侧 boto3 均按官方指引配置自定义 endpoint。
- COS 桶配置 `redactions/` 前缀的生命周期删除规则，作为临时文件硬删除兜底（对应 [current-state.md](../current-state.md) 临时文件生命周期行的缺口）。

### 数据库迁移

线上启动流程使用仅迁移入口：先取 Postgres advisory lock，再执行 drizzle 迁移，迁移记录表保证重复执行幂等，锁保证多实例并发发布时只有一个实例执行。现有 `npm run db:migrate` 在迁移后还写入本地开发种子数据（`apps/api/src/db/migrate.ts` 的 `usr_dev`、`acct_dev`、`key_dev` 与默认开发 API Key），不得进入 staging 与 live 启动流程：P1 卡先把迁移与开发种子拆分，开发种子归本地脚本并对 `APP_ENV=live` 硬拒绝，启动流程只引用拆分后的迁移入口。回退路径是用 DMC SQL 窗口手工执行 drizzle 生成的 SQL 文件。见设计假设 B。

### 配置与密钥

- 环境变量绑定服务版本，由控制台或 CLI 在发布时注入；修改密钥等于发布新版本并切流量，密钥轮换流程按此设计。
- 平台无独立 Secrets 资源，密钥以环境变量注入，不进 Git。
- 云侧最小权限：CI 子账号授予 `QcloudAccessForTCBRole` 加限定目标环境 ID 的 `tcbr:*` 自定义策略；镜像仓库使用服务级账号并限定命名空间。
- CI 侧：腾讯云子账号凭证存 GitHub Actions Secrets。

### 环境策略

- staging 与 live 各建一个 CloudBase 环境，环境是资源与计费的隔离单位，互不内网互通；TencentDB 实例、COS 桶、CLS 主题按环境独立。
- `APP_ENV=live` 与认证设计的衔接：dev session 兜底的主机名硬条件见 [auth-api-key.md](./auth-api-key.md)，staging 公网可达因此不兜底，staging 的管理验收使用 `scripts/grant-staff` 种子用户。

### 域名与备案

- API 服务不豁免 ICP 备案；云托管默认域名官方定位为开发测试，不承诺 SLA。
- 2025 年 10 月起新建环境的默认域名对浏览器导航请求校验有效期、对其他请求追加 `Content-Disposition: attachment` 头：API 冒烟（curl 与 SDK）不受影响，浏览器访问 web 受限。staging 的完整 web 验收依赖备案后绑定 staging 子域名，见设计假设 D。
- 备案的资源前置：云开发付费套餐且剩余有效期大于六个月并开启云托管固定公网 IP，或包年包月三个月以上的 CVM；顺序为先开资源、再提备案。腾讯云初审一到两个工作日，管局审核各省经验值五到二十个工作日，整体按三到四周规划。
- 商业收费 API 可能落入经营性 ICP 许可证范畴，与备案分属两件事，需单独评估。

### 观测与备份最小集

| 项 | 方案 |
|---|---|
| 日志 | 云托管 stdout 自动采集；使用自管 CLS 主题控制保留期，保留 30 天 |
| 告警一 | 云托管版本维度：CPU、内存、实例异常个数 |
| 告警二 | TencentDB：CPU、连接数、磁盘使用率 |
| 告警三 | CLS 关键字告警：ERROR 级日志 |
| 通知渠道 | 企业微信或邮件，告警功能免费 |
| 数据库备份 | TencentDB 自动备份，保留 7 天；落地时确认日志备份开启以保任意时间点恢复 |

### 构建与发布

- 构建链路主案：CloudBase 的 Git 仓库直连部署或镜像仓库自动构建，代码拉取与镜像构建发生在腾讯侧，绕开海外 GitHub runner 推送大陆镜像仓库的公网白名单问题；回退是 TCR 开公网入口加白名单后由 GitHub Actions 推送。
- 发布：`tcb` CLI 非交互登录；staging 随 main 合并自动发布，live 手动触发；灰度、全量切换与旧版本回滚使用云托管的版本与流量管理原生机制。
- GitHub Actions 保留质量门禁职责（现有 CI 不变）。

### 成本量级

| 项 | 量级（元/月，两环境合计） |
|---|---|
| TencentDB 最小规格两实例 | 约 500 到 600 |
| 云托管计算（常驻 API 与 worker） | 按量口径约 50 到 100 |
| 环境月费 | 0 到约 2400，取决于计费口径，见设计假设 C |
| COS 与 CLS | 个位数到几十 |

### 设计假设与验证点

实测验证由 staging 环境落地卡承担；实测与假设不符时，按范围外修正规则随该卡修订本页。

| # | 假设 | 依据强度 | 验证点 | 回退路径 |
|---|---|---|---|---|
| A | worker 以 `/health` 端口加最小最大实例锁 1 的形态常驻可行 | 官方文档对异步任务场景明确建议此形态 | 24 小时轮询稳定，无健康检查误杀 | worker 迁至同 VPC 轻量服务器跑容器，量级几十元每月 |
| B | 迁移在 API 容器启动时加锁执行可行 | 运行时内网可达为官方明确 | 多实例发布场景实测 | DMC SQL 窗口手工执行生成的 SQL |
| C | 按量计费口径可用，或环境月费可接受 | 官方两套文档口径冲突，纸面无法裁决 | 开通时控制台实际形态与首月账单 | 两环境月费不可接受时评估轻量服务器加 Compose 全栈部署，属 decision-log 级复审 |
| D | 默认域名可支撑 staging 的 API 冒烟 | 官方公告明确浏览器路径受限 | curl 与 SDK 冒烟实测 | 备案后 staging 绑定正式子域名 |

## 状态和失败处理

系统当前未部署，实现进度见 [current-state.md](../current-state.md)。部署后的失败处置：发布失败或新版本异常用云托管版本回滚；数据库故障按自动备份与任意时间点恢复处置；告警触达见观测最小集。

## 接口影响

无公开契约与内部 schema 变化。`workers/redact` 需要新增 `/health` HTTP 端口，属实现变化，不进 worker-engine 接缝。

## 实现拆分

| 卡 | 内容 | 依赖 |
|---|---|---|
| P1 | staging 环境落地：三单元容器化（worker 含 `/health`）、资源开通、迁移与开发种子拆分并把仅迁移入口接进启动流程、staging 专用冒烟入口（不重置本地数据、不启动本地进程、使用 staging 凭证与远端存储）对 staging 全绿；一并验证假设 A 到 D | 腾讯云账号 |
| P2 | 发布流程 CD：腾讯侧构建链路、staging 自动发布、live 手动发布与回滚 | P1 |
| P3 | 告警与备份落地：三组告警、CLS 主题、备份确认 | P1 |
| P4 | live 环境与上线验收 | P1、ICP 备案完成 |
| 并行 | ICP 备案：资源前置、提交办理、经营性许可评估 | 无 |

## 相关文档

- [deployment-and-providers.md](../architecture/deployment-and-providers.md)
- [env-config.md](./env-config.md)
- [auth-api-key.md](./auth-api-key.md)
- [local-dev.md](../delivery/local-dev.md)
- [source-index.md](../records/source-index.md)

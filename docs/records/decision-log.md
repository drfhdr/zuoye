# 决策记录

已锁定决策索引。每条保留编号、标题、一行结论和链接；细节、规范值和理由在对应的产品、契约、设计、安全合规、架构或 decision note 文档里。

硬规则见 [../architecture/invariants.md](../architecture/invariants.md)；实现完成度见 [../current-state.md](../current-state.md)。已被现实覆盖或部分实现的决策，结论行后标注“状态见 ../current-state.md”。

## D001 - 产品边界

平台本身是产品边界，名称 ModeIO API Platform；当前 active capability 是 Redaction。Dify、Coze、MCP、skills、SDK 和客户代码都是 API adapters，产品边界在 ModeIO API Platform。范围见 [README.md](../../README.md)、[redact.md](../product/redact.md) 和 [module-ownership.md](../architecture/module-ownership.md)。

## D002 - 商业边界

平台是私有商业产品，源代码、内部提示词、策略、计费逻辑和引擎实现都保持私有，几乎没有开源路径。

## D003 - 仓库形态

使用一个私有单仓库同步维护 adapters、契约、后台、引擎、测试和文档；不创建 `infra/`、`apps/admin`、`services/billing`、`services/model-router`、`packages/modeio-client`。模块清单和依赖方向见 [module-ownership.md](../architecture/module-ownership.md)，理由见 [0001-repo-structure.md](decision-notes/0001-repo-structure.md)。

## D004 - Adapter 边界

Adapters 是轻量客户端，调用入口是 ModeIO API 网关，不直接调用或嵌入内部引擎、计费、模型供应商凭证或内部策略逻辑。规则见 ../architecture/invariants.md。

## D005 - Redact 支持输入

Redact 目标支持 JSON text、`.txt`、Markdown、`.docx`、带文字层 `.pdf` 和 `.pptx`。校验、大小限制和字段规则见 ../../packages/contracts/openapi.yaml 和 [redact-api.md](../contracts/redact-api.md)；状态见 ../current-state.md。

## D006 - Redact 输出

Redact 尽量保留原格式并完成不可逆脱敏，不提供映射表、恢复或反向还原。输出格式和下载契约见 [redact-api.md](../contracts/redact-api.md)；状态见 ../current-state.md。

## D007 - 文档安全底线

安全性比版式完美更重要。DOCX/PDF/PPTX、元数据、不支持结构和输出后验证的底线见 [redaction-output-rules.md](../security-compliance/redaction-output-rules.md)。

## D008 - 脱敏样式

服务端固定使用 `mask` 且不可逆，不向 adapters 或外部 API 暴露样式选择。契约表达见 ../../packages/contracts/openapi.yaml 和 [redact-api.md](../contracts/redact-api.md)，规则见 ../architecture/invariants.md。

## D009 - 脱敏策略输入

Redact API 使用 canonical policy：`policy.enabled_categories` 控制七类内置脱敏，`email`、`phone`、`id_number`、`bank_card` 走规则检测，`person_name`、`address`、`org` 走语义检测；`policy.custom_terms` 提供自定义词条，命中自定义词条时返回 `custom_term` 类别。请求可省略 policy，由 ModeIO 默认策略解析。模板名或 profile 名不进入 API。本条由 D038 调整，字段以 [redact-api.md](../contracts/redact-api.md) 和 ../../packages/contracts/openapi.yaml 为准。

## D010 - 策略使用体验分阶段

Adapters 和客户控制台可以提供 Standard、Contact only、Custom 等 UI 模板，但调用 API 时只发送 canonical policy 或省略 policy 使用平台默认策略；服务端不保存模板名。本阶段不实现 policy CRUD；保存策略数据模型、接口和管理界面单独设计。

## D011 - SaaS 后台

API 网关的当前目标是轻量但完整的 SaaS 后台（自助注册、登录、API Key、计费界面、在线支付、用量仪表盘、日志、配额、接入引导），不含组织管理、RBAC、企业 SSO、复杂订阅和完整保存策略后台。产品面见 [console.md](../product/console.md)，状态见 ../current-state.md。

## D012 - 账户和租户命名

用户可见语言用“账户”，后端和内部架构用“租户”：用户是登录的人，账户是用户可见的资源与计费空间，租户是内部隔离模型。产品先展示个人账户体验，后端从第一天就是租户化设计。状态见 ../current-state.md。

## D013 - 计费模型

计费使用预付额度加按量扣费，不用复杂订阅；支持试用额度、在线购买、额度余额、用量账本和按操作扣费。`completed` 的 Redact job 进入扣费候选；其它终态记录用量事实。内部管理后台支付对账字段使用供应商中立投影，原始支付回调 payload 不进入中心 API contract。机制见 [billing-credit-ledger.md](../designs/billing-credit-ledger.md)；共享 schema 边界见 [api-overview.md](../contracts/api-overview.md)，状态见 ../current-state.md。

## D014 - 用量单位

内部记录原始用量单位，对用户展示额度；界面不公开换算公式。请求记录含输入类型、字符数、页数、引擎、用量单位、消耗额度和状态等元数据。用量和账本不进入 public OpenAPI；写入机制见 [billing-credit-ledger.md](../designs/billing-credit-ledger.md)，状态见 ../current-state.md。

## D015 - Redact 任务模型

Redaction 是当前 active capability，后端用任务模型；同步等待属于 adapter 体验，API 不承诺同步 inference。主输出是脱敏后文件，辅助输出含任务/请求 ID、状态、命中类别、脱敏次数和警告。链路见 [api-gateway-job-flow.md](../designs/api-gateway-job-flow.md)，契约见 [redact-api.md](../contracts/redact-api.md)。

## D016 - Dify Redact adapter 等待模型

Dify Redact adapter 使用同步轮询：提交任务、轮询完成、下载脱敏文件并返回 Dify；不使用 Webhooks 或回调。轮询参数见 [redact-api.md](../contracts/redact-api.md)，状态见 ../current-state.md。

## D017 - Agent Safety 停放已移除

Agent Safety marker 目录已移除。未来 capability 等到产品范围、API contract 和 owner 明确后再新增模块或目录；状态见 ../current-state.md。

## D018 - 引擎部署边界

当前目标中引擎的运行形态是仓库内部包或模块；Redact 可运行在 Python 后台任务进程中，仍属同一单仓库和部署边界。依赖方向见 ../architecture/invariants.md。

## D019 - 技术栈

目标技术栈：Next.js（web）、Hono（api）、Postgres、Drizzle、Better Auth（先开邮箱登录）、Postgres 任务队列、S3 兼容对象存储、Python 3.12（Redact 引擎与 worker）、Python Dify adapter、`packages/contracts` 共享契约。业务逻辑不耦合单一支付/云/存储/模型供应商。平台与认证细节见 [0003-initial-platform-and-auth.md](decision-notes/0003-initial-platform-and-auth.md)，状态见 ../current-state.md。

## D020 - 中国大陆初始部署支付和托管

当前目标中国大陆优先：默认微信支付、支付宝加后台手动额度发放，Stripe 不是中国大陆初始默认路径但保留供应商抽象；敏感文档处理链路部署在中国大陆云，锁定 Tencent Cloud 最小组件，队列用 Postgres job 表，不引入 Kubernetes/独立消息队列/Redis/复杂 IaC。细节见 [0003-initial-platform-and-auth.md](decision-notes/0003-initial-platform-and-auth.md) 和 [deployment-and-providers.md](../architecture/deployment-and-providers.md)，状态见 ../current-state.md。

## D021 - Model Redaction Engine

用户可见引擎名是 Model Redaction Engine；中国大陆初始部署默认引入第三方国产大模型参与脱敏，描述为 ModeIO 管理的脱敏引擎而非自有/自训基础模型，合同与隐私文档不得暗示无第三方模型处理。政策见 [model-provider-policy.md](../security-compliance/model-provider-policy.md)，状态见 ../current-state.md。

## D022 - Public OpenAPI scope marker

Superseded by D030. 当前 public OpenAPI 范围见 D030、[api-overview.md](../contracts/api-overview.md) 和 `../../packages/contracts/openapi.yaml`。

## D023 - 初步平台选型与认证

中国大陆部署锁定 Tencent Cloud 最小栈（CloudBase Run web/api/worker 常驻、TencentDB for PostgreSQL、COS 走 S3 兼容 API、CLS、Secrets Manager/KMS），Postgres 当队列；认证锁 Better Auth，先开邮箱登录，手机号和微信等资质就绪后再接。理由见 [0003-initial-platform-and-auth.md](decision-notes/0003-initial-platform-and-auth.md)，部署细节见 [deployment-and-providers.md](../architecture/deployment-and-providers.md)，状态见 ../current-state.md。

## D024 - Worker 数据边界与计费写入

`workers/redact` 写入范围是 job 行（状态、输出元数据、锁），`UsageRecord` 和 `CreditLedgerEntry` 由 `apps/api` 写入，金额逻辑集中在 TypeScript 一处；api↔worker 内部共享形状放进 `../../packages/contracts/schemas/internal/`。规则见 ../architecture/invariants.md，理由见 [0004-worker-data-boundary.md](decision-notes/0004-worker-data-boundary.md)，状态见 ../current-state.md。

## D025 - API Key 认证边界和格式

客户控制台和内部管理后台用 session、`/v1` 用 API Key；Key 格式 `mk_<env>_<pubid>_<secret>`，服务端保存哈希加前缀。机制见 [auth-api-key.md](../designs/auth-api-key.md)，理由见 [0005-api-key-auth-boundary.md](decision-notes/0005-api-key-auth-boundary.md)，状态见 ../current-state.md。

## D026 - 协作框架收口规则

仓库结构文档区分已落地结构与目标结构，用软标签表达状态；模块文档定义责任与边界不记人员分工，`.github/CODEOWNERS` 仅作 review 路由；每个 PR 声明 workflow module 并按模块变更协议检查相关文档同步。流程见 [team-workflow.md](../delivery/team-workflow.md)，外部契约源以 ../../packages/contracts/openapi.yaml 为准，内部共享形状以 `../../packages/contracts/schemas/internal/` 为准。CODEOWNERS 路由口径由 D039 调整。

## D027 - Dify Redact 工具形态

Dify Redact provider 展示名 `ModeIO Redact`、命名空间 `modeio_redact`、目录 `adapters/dify-redact`，固定暴露 `redact_text` 和 `redact_file` 两个工具；两者都映射到 canonical `POST /v1/redactions` envelope。创建必带 `Idempotency-Key`，同步轮询默认最长 120 秒（可配 10–300 秒）。幂等窗口、冲突码和输出形状见 [redact-api.md](../contracts/redact-api.md) 和 ../../packages/contracts/openapi.yaml，状态见 ../current-state.md。

## D028 - 数据契约分层和客户控制台和内部管理后台内部 API contract

当前数据契约分层维护：数据库、对象存储、public API、internal worker、客户控制台 internal API、内部管理后台 internal API 各有事实来源。前端依赖 `../../packages/contracts/openapi.internal.yaml` 和 [console-api.md](../contracts/console-api.md)，不直接依赖 Postgres 表。Redact create 幂等用独立 `redaction_create_idempotency` 实体，不混入 `redaction_job`。客户控制台和内部管理后台路由固定 `/console/*` 和 `/admin/*`，使用 session 边界且不接受 API Key；当前实现仍是本地 dev guard，生产登录接入状态见 [current-state.md](../current-state.md)。Internal OpenAPI 记录当前已实现 internal API；write、payment、audit 和更多筛选能力等到真实 DB、route、页面和测试证据落地后再进入 contract。契约见 `../../packages/contracts/openapi.internal.yaml` 和 [console-api.md](../contracts/console-api.md)，状态见 ../current-state.md。

## D029 - API Platform capability 和 adapter 边界

ModeIO API Platform 暴露 capability APIs；channel-specific integrations 是 adapters。`/v1/redactions` 保持第一条 canonical Redaction Job API，所有 adapters 和直接 API 客户共用该 contract；模型、runtime、供应商和文档处理策略留在平台内部。契约见 [redact-api.md](../contracts/redact-api.md)，模块边界见 [module-ownership.md](../architecture/module-ownership.md)。

## D030 - Redaction create envelope 和 policy resolution

`POST /v1/redactions` 使用 adapter-agnostic create envelope：JSON text 或 multipart `request` JSON + `file`。这是当前唯一 public create contract。`policy` 可选；服务端解析 request policy 或 ModeIO 默认策略，job 保存完整 effective policy snapshot，public response 返回 policy summary，不回显 `custom_terms` 原文。用量和额度账本不进入 public OpenAPI。契约见 [redact-api.md](../contracts/redact-api.md) 和 ../../packages/contracts/openapi.yaml，模块边界见 [module-ownership.md](../architecture/module-ownership.md)。

## D031 - Redaction create 必填 Idempotency-Key

`POST /v1/redactions` 必须携带客户端生成的 `Idempotency-Key`。同一次逻辑 create 的网络重试复用同一个 key；同 key 同请求指纹返回同一个 `job_id`，同 key 不同请求指纹返回 `409 IDEMPOTENCY_KEY_REUSED`。服务端不生成 fallback key，`metadata.external_id` 不参与幂等语义。契约见 [redact-api.md](../contracts/redact-api.md) 和 ../../packages/contracts/openapi.yaml。

## D032 - 接缝 contract 分层

当前接缝 contract 分四层维护：public Redaction API 用 `../../packages/contracts/openapi.yaml`；客户控制台和内部管理后台 internal HTTP API 用 `../../packages/contracts/openapi.internal.yaml`；API、worker、engine 和 settlement 的内部处理形状用 `../../packages/contracts/schemas/internal/`；adapter 接入规则用 [adapter-contract.md](../contracts/adapter-contract.md)。未来 provider、payment、manual grant 和 audit 等到真实 DB、route、runtime、页面和测试证据落地后再进入对应 contract。

## D033 - 文档更新模式和追溯规则

文档分为稳定入口、同步文档和追加记录三类。稳定入口默认不随功能开发改动；同步文档随代码、contract、运行状态、产品范围或部署假设同步；追加记录通过新增条目、复查信息或 superseded 标记保留历史。[change-routing.md](../change-routing.md) 承载仓库级变更归属、同步事实源和验证入口，不承载代码文件导航；文档目的、更新触发和追溯规则由 [documentation-model.md](../documentation-model.md) 承载。[start-here.md](../start-here.md) 是一次性上手快照，日常事实源以 [change-routing.md](../change-routing.md)、[current-state.md](../current-state.md) 和 contract 文档为准。更新触发矩阵的归属由 D034 调整。

## D034 - 同步矩阵单一事实源

变更类型到同步事实源和验证入口的矩阵由 [change-routing.md](../change-routing.md) 的变更归属表单独维护。[documentation-model.md](../documentation-model.md) 承载更新模式、文件归类和追溯规则；[team-workflow.md](../delivery/team-workflow.md) 承载模块声明、负责人口径和评审要求；PR 模板作为执行入口引用该矩阵。文档相对链接和 `docs/` 归类注册由 `npm run check:docs` 检查。本条调整 D033 中更新触发表的归属。

## D035 - 结算与生命周期维护循环

终态 job 的结算、`completed -> expired` 转换、毒 job 判定和幂等记录清理由 `apps/api` 进程内的维护循环驱动：按 `settled_at IS NULL` 标记扫描，逐 job 事务结算；单 job 的 `GET` 和 `download` 保留即时结算。计费语义：结算永远成功、余额可以为负、准入控制在 create 时执行；准入 gate 与扣费策略和试用额度发放一起实现，当前不落代码。输入对象由 worker 在写完终态后 best-effort 删除，对象存储 lifecycle 规则兜底。本条收口 [0004-worker-data-boundary.md](decision-notes/0004-worker-data-boundary.md) follow-up 留白的结算触发方式；备选方案见 [0006-settlement-lifecycle.md](decision-notes/0006-settlement-lifecycle.md)，机制见 [api-gateway-job-flow.md](../designs/api-gateway-job-flow.md) 和 [billing-credit-ledger.md](../designs/billing-credit-ledger.md)。

## D036 - 签名下载 URL

`output_file.download_url` 是带 HMAC token 的 ModeIO API URL：token 由服务端签名密钥对 `job_id` 和输出过期时间计算，有效期天然绑定 `output_file.expires_at`；`/v1/redactions/{job_id}/download` 同时接受 Bearer API Key 和合法 token 两种凭证。不采用对象存储 presign URL，保持 `apps/api` 单边界和结算挂点。契约见 [redact-api.md](../contracts/redact-api.md) 和 ../../packages/contracts/openapi.yaml，风险口径见 [data-handling.md](../security-compliance/data-handling.md)。

## D037 - v1 上线范围与判据

v1 上线的工程判据是六条主线全部完成并通过生产环境端到端验收：真实脱敏引擎、登录与账户（Better Auth 替换 dev guard）、计费闭环（charge policy 生效、余额真实扣减、余额不足拒绝语义、admin 手动发放）、部署与生产运维（CloudBase Run 双环境、日志告警、备份、发布流程）、平台防护与审计（per-key 限流、管理操作审计、密钥泄露响应）、Dify 插件打包。在线支付渠道排除出 v1：首发充值走 admin 手动发放与线下收款，扣费与支付渠道解耦，计费闭环不被支付接入阻塞。前端打磨与工程协作为非阻塞长期池，不进入上线判据。执行顺序采用部署先行：staging 环境在引擎完成前先行跑通，尽早暴露 CloudBase Run 的不确定性并为全部主线提供真实验证场。上线进度由 GitHub milestone 承载，方向拆分与任务排期留在 issue 与看板，不进入长期文档。

## D038 - 脱敏能力分层与计价模式

检测质量单档：全部内置类别对全部客户可用，免费与付费只区分额度，不按检测机制或实体种类分层。计价两档：文本按字符量、文档按页；数值与月度免费额度随计费方案确定。内置类别集合扩展至七类：新增 `person_name`、`address`、`org`；四个模式类别用规则加校验算法，三个语义类别经境内模型供应商的 LLM 抽取实现，初期选用 DeepSeek 旗舰对话模型（凭证走 `MODEL_PROVIDER_*` 配置），第三方模型服务的披露与适配边界按 [model-provider-policy.md](../security-compliance/model-provider-policy.md) 执行。契约枚举与 schema 的同步随语义类别实现执行 [change-routing.md](../change-routing.md)「内置脱敏类别集合」行的全量清单，执行时在 D009 标记「由 D038 调整」。自托管开源模型是已评估的演进选项，迁移触发条件是供应商调用成本超过自托管固定成本或客户合规要求。自定义指令（自然语言描述抽取目标，同一供应商集成实现）定位为 v2 辅助能力，不作硬承诺；`openai/privacy-filter` 因中文能力不足排除。机制见 [redact-engine.md](../designs/redact-engine.md)，背景与备选方案见 [0007-redaction-engine-strategy.md](decision-notes/0007-redaction-engine-strategy.md)，依据见 [source-index.md](./source-index.md) 的 S014、S015、S016。

## D039 - 评审路由现实化

仓库私有且组织在 GitHub Free plan，CODEOWNERS 与 branch protection 不生效：合并 PR 上的自动评审请求从未发生。`.github` 下的 CODEOWNERS 文件已删除，本条取代 D026 中「CODEOWNERS 仅作 review 路由」的口径。当前评审路由为手动流程：合并前置是 CI 全绿加 Codex 评审意见全部 resolve，作者自合；高风险变更清单由 [team-workflow.md](../delivery/team-workflow.md) 审查一节维护，合并前手动请求对应负责人 review。仓库升级付费 plan 后按该清单重建 CODEOWNERS 恢复自动路由。评审意见的写法约定住根 [AGENTS.md](../../AGENTS.md) 的 Review guidelines。

# 来源索引

外部来源和复查入口放在这里。已经影响产品、架构、接口、部署或合规决定的研究结论，写入对应的 `decision-notes/`。

## 条目模板

```md
## S000 - 主题

- 来源: [标题](https://example.com)
- 来源类型: 官方文档 / 市场 / 仓库 / 实测
- 支持内容: 这份来源能支持或限制什么判断。
- 用于: `decision-notes/0000-example.md` 或相关设计文档。
- 复查时间: 哪个实现、发布或客户交付前必须复查。
- 最后检查: YYYY-MM-DD
```

## 来源

## S001 - Dify Plugin 基础

- 来源: [Dify Plugin](https://docs.dify.ai/en/develop-plugin/getting-started/getting-started-dify-plugin)
- 来源: [Tool Plugin](https://docs.dify.ai/en/develop-plugin/dev-guides-and-walkthroughs/tool-plugin)
- 来源类型: official docs
- 支持内容: Dify 插件用于把外部服务、函数或工具接入 Dify；一个 Tool Plugin provider 可以包含工具定义、provider 配置、功能代码、调试和打包流程。
- 用于: [0001-repo-structure.md](decision-notes/0001-repo-structure.md)，`decision-log.md` 的 Dify Redact 工具形态，Dify Redact adapter 设计。
- 复查时间: 实现 `adapters/dify-redact`。
- 最后检查: 2026-06-29

## S002 - Dify Tool 文件和结构化返回

- 来源: [Tool Return](https://docs.dify.ai/en/develop-plugin/features-and-specs/plugin-types/tool)
- 来源: [Multimodal Tool](https://docs.dify.ai/en/develop-plugin/dev-guides-and-walkthroughs/develop-multimodal-data-processing-tool)
- 来源: [Tool Plugin](https://docs.dify.ai/en/develop-plugin/dev-guides-and-walkthroughs/tool-plugin)
- 来源类型: official docs
- 支持内容: Dify Tool 可以返回 text、links、images、file BLOB、JSON 和 workflow output schema；工具参数和 provider credential 由插件 YAML 定义。文件输入、文件输出和 file object 细节需要在实现插件时按目标 Dify 版本复查。
- 用于: Dify Redact adapter 体验设计，[redact-api.md](../contracts/redact-api.md)，`decision-log.md` 的 Dify Redact 工具形态。
- 复查时间: 实现 `adapters/dify-redact` 输出 smoke。
- 最后检查: 2026-06-29

## S005 - Tencent Cloud CloudBase Run

- 来源: [CloudBase Run Overview](https://docs.cloudbase.net/en/run/introduction)
- 来源: [Tencent CloudBase Run Introduction](https://www.tencentcloud.com/document/product/1266/71705)
- 来源: [CloudBase Run deployment notes](https://docs.cloudbase.net/en/ai/agent-development/deployment/cloud-run)
- 来源类型: official docs
- 支持内容: CloudBase Run 支持 container service、自动扩缩容、可缩到 0、可配置最小和最大实例；worker 常驻、缩容和后台任务稳定性需要单独验证。
- 用于: [0003-initial-platform-and-auth.md](decision-notes/0003-initial-platform-and-auth.md)，[deployment-and-providers.md](../architecture/deployment-and-providers.md)。
- 复查时间: CloudBase Run worker 最小实例数、锁续租或 beta 部署步骤定稿前。
- 最后检查: 2026-06-24

## S006 - CloudBase WeChat Pay 集成入口

- 来源: [WeChat Pay - CloudBase](https://docs.cloudbase.net/en/workflow/nodes/actions/wxpay)
- 来源类型: official docs
- 支持内容: CloudBase 提供 WeChat Pay JSAPI 下单相关能力；真实商户接入仍需复查微信支付商户平台、证书、回调和产品开通要求。
- 用于: [billing-credit-ledger.md](../designs/billing-credit-ledger.md)，[deployment-and-providers.md](../architecture/deployment-and-providers.md)。
- 复查时间: 接入微信支付。
- 最后检查: 2026-06-24

## S007 - Alipay 电脑网站支付

- 来源: [电脑网站支付产品介绍](https://opendocs.alipay.com/open/270/105898)
- 来源: [产品资费、申请条件说明](https://opendocs.alipay.com/b/03aia1)
- 来源: [电脑网站支付申请条件](https://opendocs.alipay.com/b/03ah5w)
- 来源类型: official docs
- 支持内容: 电脑网站支付的产品形态、资费入口和 ICP 备案相关申请条件需要在支付接入前复查。
- 用于: [billing-credit-ledger.md](../designs/billing-credit-ledger.md)，[deployment-and-providers.md](../architecture/deployment-and-providers.md)。
- 复查时间: 接入支付宝支付。
- 最后检查: 2026-06-24

## S008 - OpenAPI 和异步任务契约

- 来源: [OpenAPI Specification v3.1.0](https://spec.openapis.org/oas/v3.1.0.html)
- 来源: [OpenAPI Best Practices](https://learn.openapis.org/best-practices.html)
- 来源: [Microsoft REST API Guidelines](https://github.com/microsoft/api-guidelines/blob/vNext/azure/Guidelines.md)
- 来源: [Google AIP-151 Long-running operations](https://google.aip.dev/151)
- 来源: [Google AIP-193 Errors](https://google.aip.dev/193)
- 来源类型: official docs
- 支持内容: OpenAPI 适合作为 HTTP API 的共享契约；API 描述应保持单一事实来源；长任务适合返回可轮询 operation/job；错误响应需要稳定且可机器读取。
- 用于: `decision-log.md` D030，[api-overview.md](../contracts/api-overview.md)，[redact-api.md](../contracts/redact-api.md)。
- 复查时间: 增加 contract CI 或对 API 契约做破坏性变更前。
- 最后检查: 2026-06-24

## S009 - Dify 插件签名和私有安装

- 来源: [Sign Plugins for Third-Party Signature Verification](https://docs.dify.ai/en/develop-plugin/publishing/standards/third-party-signature-verification)
- 来源: [Package as Local File and Share](https://docs.dify.ai/en/develop-plugin/publishing/marketplace-listing/release-by-file)
- 来源类型: official docs
- 支持内容: `.difypkg` 适合 private plugin、internal testing 和小范围分发；self-hosted Dify 默认会进行签名校验，私有插件需要签名、公钥信任或受控关闭校验。
- 用于: Dify Redact adapter beta 分发设计，[testing-strategy.md](../delivery/testing-strategy.md)。
- 复查时间: 私有 beta 发包前。
- 最后检查: 2026-06-25

## S010 - Dify 插件执行和输出限制

- 来源: [Tool Return](https://docs.dify.ai/en/develop-plugin/features-and-specs/plugin-types/tool)
- 来源: [Environment Variables](https://docs.dify.ai/en/self-host/deploy/configuration/environments)
- 来源类型: official docs
- 支持内容: Dify Tool 可以返回 `files`、`text` 和 `json` 等标准变量；自托管默认 workflow 执行时间和 plugin daemon timeout 给 Redact adapter 最长等待时间提供上限参考。
- 用于: `decision-log.md` 的 Dify Redact 工具形态，[redact-api.md](../contracts/redact-api.md)，[README.md](../../adapters/dify-redact/README.md)。
- 复查时间: 实现 `adapters/dify-redact` 输出和轮询逻辑。
- 最后检查: 2026-06-29

## S011 - HTTP 幂等键

- 来源: [The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)
- 来源: [Stripe Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- 来源类型: official docs / vendor docs
- 支持内容: 客户端生成幂等键、服务端把幂等键绑定到请求参数或请求指纹、重复请求返回同一结果、同 key 不同参数应报错。
- 用于: `../../packages/contracts/openapi.yaml`，[redact-api.md](../contracts/redact-api.md)，[adapter-contract.md](../contracts/adapter-contract.md)，`decision-log.md` 的 Dify Redact 工具形态、D031 和 D032。
- 复查时间: 实现 `POST /v1/redactions` 幂等存储和冲突处理。
- 最后检查: 2026-06-29

## S012 - 文档分层和漂移控制

- 来源: [Diataxis](https://diataxis.fr/)
- 来源: [Docs as Code - Write the Docs](https://www.writethedocs.org/guide/docs-as-code/)
- 来源: [Architecture Decision Record examples](https://github.com/architecture-decision-record/architecture-decision-record)
- 来源: [Architecture Decision Record - Martin Fowler](https://martinfowler.com/bliki/ArchitectureDecisionRecord.html)
- 来源: [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/)
- 来源: [Custom instructions with AGENTS.md - OpenAI Developers](https://developers.openai.com/codex/guides/agents-md)
- 来源: [How Claude Code works in large codebases](https://claude.com/blog/how-claude-code-works-in-large-codebases-best-practices-and-where-to-start)
- 来源: [Ask HN: manage drift between implemented code and documentation](https://news.ycombinator.com/item?id=40317113)
- 来源类型: framework / community / repository / article
- 支持内容: 文档按不同读者需求和维护模式分层；文档和代码使用同一套 Git、review 和自动检查流程；ADR 使用追加和 superseded 机制保留决策历史；agent instructions 需要短、分层、按目录承载局部规则；变更分流应承载 repo 级判断，不重复代码级导航。
- 用于: [documentation-model.md](../documentation-model.md)、[change-routing.md](../change-routing.md)、[AGENTS.md](../../AGENTS.md)、[pull_request_template.md](../../.github/pull_request_template.md)、[team-workflow.md](../delivery/team-workflow.md)。
- 复查时间: 调整文档系统、PR 模板或新增文档分类前。
- 最后检查: 2026-07-02

## S013 - Exa dashboard 设计参考

- 来源: [Exa Dashboard](https://dashboard.exa.ai)（Mobbin 整理的界面截图集，2026-01 快照）
- 来源类型: 产品截图 / 设计参考
- 支持内容: `apps/web` 第一版界面的设计语言基线：分组侧边栏、表单行规范、表格与空态、密钥管理流程、用量账单页骨架、模态与 toast 模式。参考设计语言，功能范围以 ModeIO product 文档为准。
- 用于: [web-design.md](../product/web-design.md)，精选资产在 `../assets/design-refs/exa-2026-01/`。
- 复查时间: 冻结快照，无需跟踪 Exa 改版；更换参考对象时新增条目。
- 最后检查: 2026-07-02

## S014 - PII 脱敏产品定价模式

- 来源: [AWS Comprehend PII 定价](https://aws.amazon.com/comprehend/pricing/)、[Google Cloud DLP 定价](https://cloud.google.com/sensitive-data-protection/pricing)、[Azure AI Language 定价](https://azure.microsoft.com/en-us/pricing/details/language/)、[华为云 DSC 计费](https://support.huaweicloud.com/price-dsc/price-dsc-pdf.pdf)、[Nutrient 按页定价](https://www.nutrient.io/api/documentation/pricing/)
- 来源类型: 厂商定价页
- 支持内容: 行业按数据量计价、不按实体种类分层；免费层主流为月度额度；保格式文档脱敏按页计价，较纯文本 API 溢价约一个数量级。支撑质量单档、计价两档、免费为额度的模式决定。
- 用于: [decision-log.md](./decision-log.md) D038、[0007-redaction-engine-strategy.md](decision-notes/0007-redaction-engine-strategy.md)、[redact-engine.md](../designs/redact-engine.md)。
- 复查时间: 计费方案定价数值确定前。
- 最后检查: 2026-07-03

## S015 - 中文 PII 检测模型选型

- 来源: [openai/privacy-filter 模型卡](https://huggingface.co/openai/privacy-filter)、[中文能力讨论](https://huggingface.co/openai/privacy-filter/discussions/6)、[bert4ner-base-chinese](https://huggingface.co/shibing624/bert4ner-base-chinese)、[PP-UIE 文档](https://paddlenlp.readthedocs.io/zh/latest/llm/application/information_extraction/README.html)、[多语言 PII 评测](https://arxiv.org/html/2510.07551v1)
- 来源类型: 模型卡 / 官方文档 / 论文
- 支持内容: privacy-filter 以英文为主、无中文指标，排除于当前路线；bert4ner 中文人名/地名/机构 F1 约 95%，CPU 可推理；PP-UIE 自然语言 schema 生成式抽取零样本 F1 约 0.7；两者构成自托管演进选项的候选，自托管推理成本量级为每千页数元内。
- 用于: [redact-engine.md](../designs/redact-engine.md)、[decision-log.md](./decision-log.md) D038、[0007-redaction-engine-strategy.md](decision-notes/0007-redaction-engine-strategy.md)。
- 复查时间: 语义类别实现卡（B5）与自定义指令卡（B6）动工前。
- 最后检查: 2026-07-03

## S016 - DeepSeek 模型服务

- 来源: [DeepSeek API 文档](https://api-docs.deepseek.com/)、[Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing)
- 来源类型: 官方文档 / 定价页
- 支持内容: OpenAI 兼容接口与结构化输出可用；现役模型为 `deepseek-v4-flash` 与 `deepseek-v4-pro`（`deepseek-chat`、`deepseek-reasoner` 于 2026-07-24 弃用，实现时以现役旗舰为准）；v4-pro 量级约每百万输入 token 零点四美元级、输出零点九美元级，折算语义检测每页边际成本在分位以内。风险项：其面向用户的隐私政策载明输入可能用于改进与训练模型，开放平台 API 条款的数据留存与训练使用约定必须在生产启用前逐条审查，必要时取得不用于训练的书面约定。
- 用于: [decision-log.md](./decision-log.md) D038、[0007-redaction-engine-strategy.md](decision-notes/0007-redaction-engine-strategy.md)、[redact-engine.md](../designs/redact-engine.md)。
- 复查时间: 语义类别实现（B5）生产启用前，按 [model-provider-policy.md](../security-compliance/model-provider-policy.md) 完成条款审查；供应商价格或模型线变化时。
- 最后检查: 2026-07-04

## S017 - 腾讯云 CloudBase 云托管

- 来源: [开发指南](https://docs.cloudbase.net/run/develop/developing-guide)、[版本配置与伸缩](https://docs.cloudbase.net/run/deploy/version-setting)、[部署失败 FAQ](https://docs.cloudbase.net/run/faq/deploy)、[新版控制台服务说明](https://cloud.tencent.com/document/product/1243/77197)、[存量云托管代码规范](https://cloud.tencent.com/document/product/1243/53551)、[资源包计费](https://cloud.tencent.com/document/product/1243/90265)、[默认域名与自定义域名](https://cloud.tencent.com/document/product/1243/77191)、[灰度发布](https://cloud.tencent.com/document/product/1243/77192)、[默认域名限制公告](https://cloud.tencent.com/announce/detail/2119)
- 来源类型: 官方文档 / 官方公告
- 支持内容: 服务必须监听 HTTP 端口且健康检查为端口探活，无 Job 型工作负载，异步任务场景官方建议最小实例不为零；环境变量绑定版本；版本流量支持灰度与回滚；计费存在按量与环境月费两套口径，自有 VPC 在新版口径要求高级定制版；2025-10 起新环境默认域名对浏览器导航受限。支撑部署形态、worker 常驻假设与成本假设。
- 用于: [deployment.md](../designs/deployment.md)。
- 复查时间: staging 环境落地卡开通资源时核对计费口径与产品线形态。
- 最后检查: 2026-07-07

## S018 - TencentDB for PostgreSQL

- 来源: [网络访问与公网地址](https://cloud.tencent.com/document/product/409/67114)、[VPC 内访问](https://cloud.tencent.com/document/product/409/67021)、[备份概述](https://cloud.tencent.com/document/product/409/68388)、[任意时间点恢复](https://cloud.tencent.com/document/product/409/94889)、[DMC SQL 窗口](https://cloud.tencent.com/document/product/409/129971)、[云托管访问数据库](https://cloud.tencent.com/document/product/1243/49261)
- 来源类型: 官方文档
- 支持内容: 默认内网访问，公网地址仅建议管理用途且无 SLA；云托管构建与部署阶段不可达内网库、运行时可达；自动备份默认保留 7 天，支持任意时间点恢复，云盘版日志备份可被关闭；DMC 可对 PostgreSQL 手工执行 SQL，SQL 变更工单不支持 PostgreSQL。支撑同 VPC 连通方案与迁移执行假设。
- 用于: [deployment.md](../designs/deployment.md)。
- 复查时间: staging 环境落地卡实测迁移路径时。
- 最后检查: 2026-07-07

## S019 - COS S3 兼容

- 来源: [S3 兼容说明](https://cloud.tencent.com/document/product/436/37421)、[使用 AWS SDK 访问](https://cloud.tencent.com/document/product/436/41284)、[生命周期管理](https://cloud.tencent.com/document/product/436/8280)
- 来源类型: 官方文档
- 支持内容: 支持 SigV4 与自定义 endpoint 的 S3 兼容访问，Node AWS SDK 与 boto3 有官方配置指引；2024 年后新建桶仅支持 virtual-hosted-style；生命周期规则支持按前缀自动删除。支撑存储代码本地与线上同构、临时文件硬删除兜底。
- 用于: [deployment.md](../designs/deployment.md)。
- 复查时间: staging 环境落地卡配置桶与生命周期时。
- 最后检查: 2026-07-07

## S020 - ICP 备案与发布链路

- 来源: [首次备案流程](https://cloud.tencent.com/document/product/243/18909)、[备案审核时长 FAQ](https://cloud.tencent.com/document/product/243/19650)、[备案云资源要求](https://cloud.tencent.com/document/product/243/18905)、[经营性备案说明](https://cloud.tencent.com/document/product/243/37402)、[TCR 公网访问控制](https://cloud.tencent.com/document/product/1141/39287)、[GitHub Actions 推送 TCR 示例](https://www.tencentcloud.com/zh/document/product/1094/41221)、[tcb CLI 登录](https://cloud.tencent.com/document/product/876/41539)、[TCR 服务级账号](https://cloud.tencent.com/document/product/1141/89137)、[CloudBase 环境级权限策略](https://cloud.tencent.com/document/product/1243/78674)
- 来源类型: 官方文档
- 支持内容: API 服务不豁免 ICP 备案；备案需先满足云资源前置条件，腾讯初审一到两个工作日、管局审核各省经验五到二十个工作日；经营性 ICP 许可证为独立流程。TCR 默认拒绝公网访问，海外 runner 直推需白名单，腾讯侧构建可绕开；tcb CLI 支持非交互登录，CAM 有环境级最小权限策略模板。支撑备案计划、构建链路主案与最小权限方案。
- 用于: [deployment.md](../designs/deployment.md)。
- 复查时间: ICP 备案卡启动时；CD 发布流程卡实现时。
- 最后检查: 2026-07-07

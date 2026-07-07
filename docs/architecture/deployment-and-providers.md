# 部署与供应商边界

## 中国大陆初始部署

中国大陆客户的敏感文档处理链路部署在中国大陆云服务上。起步方案锁定 Tencent Cloud 最小组件部署，理由见 [0003-initial-platform-and-auth.md](../records/decision-notes/0003-initial-platform-and-auth.md)。

## Tencent Cloud 初始选型

| 模块 | 产品 | 用法 |
|---|---|---|
| 用户平台和管理平台 | CloudBase Run | 部署 `apps/web`，一个 Next.js 应用内分 `/console` 和 `/admin`。 |
| ModeIO API | CloudBase Run | 部署 `apps/api`，承载 public API、客户控制台 API 和内部管理后台 API。 |
| Redact worker | CloudBase Run | 部署 `workers/redact`，常驻容器，从 Postgres job table 轮询领取任务。 |
| 数据库 | TencentDB for PostgreSQL | 存 account、API Key、job、usage、credit ledger 和审计元数据。 |
| 临时文件 | COS | 私有 bucket，应用侧走 S3 兼容 API，保存原始上传文件和脱敏后文件，配置短期过期。 |
| 日志 | CLS | 记录 API、worker、支付回调和模型调用摘要日志。 |
| 密钥 | Secrets Manager、KMS 或环境变量 | 存模型供应商凭证、支付证书和数据库连接信息。 |

Redact worker 必须是独立进程或容器。文档脱敏任务时间长，API 负责创建 job、返回状态和下载结果。

## 本地与线上结构

对象存储走 COS 的 S3 兼容 API，使本地 MinIO 与线上 COS 用同一套存储代码。本地环境构成、技术栈和脚本语义见 [local-dev.md](../delivery/local-dev.md)；具体环境变量和密钥契约见 [env-config.md](../designs/env-config.md)；部署形态、环境策略、备案路径与发布机制的方案见 [deployment.md](../designs/deployment.md)。

## 部署对照图

本图说明本地和中国大陆初始部署的运行单元与供应商依赖；Redaction job 的读写时序见 [api-gateway-job-flow.md](../designs/api-gateway-job-flow.md)。

```mermaid
flowchart TB
  subgraph local["本地开发"]
    dev["./scripts/dev"]
    webdev["npm run web:dev"]
    lapi["apps/api<br/>Hono"]
    lworker["workers/redact<br/>Python worker"]
    lengine["engines/redact"]
    lpg["Postgres<br/>Docker"]
    lminio["MinIO<br/>S3 兼容对象存储"]
    lweb["apps/web<br/>/console + /admin"]

    dev --> lapi
    dev --> lworker
    dev --> lpg
    dev --> lminio
    webdev --> lweb
    lapi --> lpg
    lapi --> lminio
    lworker --> lpg
    lworker --> lminio
    lworker --> lengine
    lweb --> lapi
  end

  subgraph china["中国大陆初始部署"]
    cbrWeb["CloudBase Run<br/>apps/web"]
    cbrApi["CloudBase Run<br/>apps/api"]
    cbrWorker["CloudBase Run<br/>workers/redact"]
    engine["engines/redact<br/>打进 worker 镜像"]
    tdb["TencentDB for PostgreSQL"]
    cos["COS<br/>S3 兼容 API"]
    cls["CLS<br/>日志和监控"]
    secrets["Secrets Manager / KMS"]
    model["国内模型供应商<br/>真实 engine 配置后可选"]
    pay["微信支付 / 支付宝<br/>支付目标挂点"]
    mail["邮件服务<br/>通知目标挂点"]

    cbrWeb --> cbrApi
    cbrApi --> tdb
    cbrApi --> cos
    cbrApi -. 支付和入账目标 .-> pay
    cbrApi -. 通知目标 .-> mail
    cbrApi --> cls
    cbrApi --> secrets

    cbrWorker --> tdb
    cbrWorker --> cos
    cbrWorker --> engine
    engine -. 可选，经 ModeIO wrapper .-> model
    cbrWorker --> cls
    cbrWorker --> secrets
  end
```

## 供应商适配

供应商集成放在窄适配层后面。业务逻辑不得直接耦合单一支付供应商、云厂商、对象存储 SDK 或模型供应商。

中国大陆支付方式：

- 微信支付；
- 支付宝；
- 后台手动额度发放，用于银行转账、测试额度、客户补偿、销售赠送和运营修正。

供应商回调和后台手动发放都通过额度账本落账。余额单一写入方和不绕账本改余额的规则见 [invariants.md](./invariants.md)。

## 模型供应商

中国大陆部署中，Model Redaction Engine（模型脱敏引擎）可以调用第三方国产模型供应商。

普通产品界面隐藏具体供应商细节，但安全、隐私和合同语言不能暗示没有第三方模型处理。具体披露口径和实现要求见 [model-provider-policy.md](../security-compliance/model-provider-policy.md)。

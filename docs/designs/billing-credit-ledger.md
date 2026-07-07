# 用量记录与额度账本

用量记录、额度账本、支付入账、手动发放和审计写入规则如下。当前字段事实以数据库 schema、`../../packages/contracts/schemas/internal/usage-settlement-input.schema.json`、`../../packages/contracts/openapi.internal.yaml` 和 [console-api.md](../contracts/console-api.md) 为准。

## 基本模型

`UsageRecord` 记录一次可计量操作的运行事实。

`CreditLedgerEntry` 记录一次余额变化。

| 对象 | 记录内容 | 示例 |
|---|---|---|
| `UsageRecord` | 发生了什么操作，产生了多少原始用量。 | Redact 处理了一个文件，输入大小为 245000 bytes。 |
| `CreditLedgerEntry` | 账户余额为什么增加或减少。 | Redact job 扣除 credits，或支付成功增加 credits。 |

余额变化必须通过 `CreditLedgerEntry`。余额快照只能在写入账本的同一事务中更新，并且必须能从账本重建。

## 写入边界

- `apps/api` 写 `UsageRecord` 和 `CreditLedgerEntry`。
- `workers/redact` 写入范围是 job 状态、输出 metadata 和 worker 锁字段。
- Redact job response 不返回扣费摘要；客户控制台和内部管理后台从用量和账本读取。
- 写余额、扣费、退款和手动发放必须经过同一个账本写入函数。

跨模块硬规则见 [invariants.md](../architecture/invariants.md)。

## 账本事件

账本事件包括在线购买到账、后台手动发放、操作扣费、退款或额度退还、运营修正。`entry_type` 的当前取值为 `purchase`、`manual_grant`、`usage_charge`、`refund` 和 `adjustment`。

支付失败、支付取消、回调异常和对账差异优先写支付或审计记录；只有余额变化才写 `CreditLedgerEntry`。

## 账本写入函数

所有余额变化使用同一个内部函数：`apps/api/src/billing/ledger.ts` 的 `createLedgerEntry`。本地开发账户的初始额度也经它入账（`manual_grant:dev-bootstrap`，由 `db:migrate` 执行），保证"余额是账本的结果"从第一条数据起成立。

写入函数负责：

1. 校验 `account_id` 和 `tenant_id`。
2. 校验 `delta_credits`。
3. 校验 `idempotency_key`。
4. 在事务中写入 `CreditLedgerEntry`。
5. 在同一事务中更新余额快照。
6. 写入 `balance_after`。
7. 写入必要审计元数据。

`idempotency_key` 推荐格式：

```text
payment:{provider}:{provider_transaction_id}
manual_grant:{admin_action_id}
usage_charge:redaction:{job_id}
refund:redaction:{job_id}
adjustment:{admin_action_id}
```

同一来源类型必须使用稳定幂等键。

## 用量记录

Redact job 进入终态后，由 `apps/api` 幂等写入一条 `UsageRecord`。同一个 Redact job 的同类用量记录只能有一条，可用 `(product, operation, job_id)` 保证唯一。

字段以数据库 schema 和 `../../packages/contracts/schemas/internal/usage-settlement-input.schema.json` 为准。结算步骤从 job 行、对象 metadata 和 worker 结果中读取输入类型、大小、页数、提取字符数、状态和错误摘要。

## Redact 扣费链路

Redact 扣费挂载点：

1. `POST /v1/redactions` 做账户状态检查，保留额度准入挂点。
2. job 创建成功后写 job，不写账本。
3. worker 把 job 置为终态。
4. `apps/api` 维护循环（或单 job 读的即时结算）在同一事务内写 `UsageRecord`、执行扣费判定并置 `settled_at`。
5. 计费策略决定是否写 `CreditLedgerEntry`。

只有 `completed` 的 Redact job 进入扣费候选。`failed`、`unsupported` 和 `expired` 只记录用量事实。

额度换算放在独立 policy 函数中，不能散落在 API handler、worker 或 adapter 代码里。

结算触发方式见 [api-gateway-job-flow.md](api-gateway-job-flow.md) 的维护循环和 [0006-settlement-lifecycle.md](../records/decision-notes/0006-settlement-lifecycle.md)。当前 charge policy 未配置，默认决策为 `no_charge_configured`，不会写 `usage_charge` 或 0-credit `CreditLedgerEntry`。真实价格策略接入后，只有产生余额变化时才写 `CreditLedgerEntry`。

## 准入与负余额

预付费模型下的固定语义（D035）：

- 结算永远成功：job 已完成的工作不能回滚，扣费在结算时无条件执行，账户余额可以为负。
- 准入控制在 create 时执行：余额不足的账户在 `POST /v1/redactions` 被拒绝创建新 job，不影响已创建 job 的处理、查询和下载。
- 准入 gate 与扣费策略、试用额度发放一起实现；试用发放流程存在之前不启用 gate，避免初始余额为 0 的新账户被卡死。

## 在线购买

中国大陆初始支付供应商：

- 微信支付
- 支付宝

目标购买链路：

1. 用户在客户控制台发起额度购买。
2. 系统创建内部 payment order。
3. 用户跳转或扫码支付。
4. 支付供应商回调。
5. API 验签并做幂等校验。
6. 支付确认成功后写 `CreditLedgerEntry`，`entry_type: purchase`。
7. 客户控制台展示余额变化和购买记录。

同一支付供应商交易号只能增加一次余额。

支付订单、对账页面、回调验签和供应商交易号尚未进入当前 internal API contract。实现支付前，先补 DB、route、页面和测试证据，再把供应商中立 projection 写入 `../../packages/contracts/openapi.internal.yaml`。

## 手动额度发放

手动发放用于线下付款、测试额度、客户补偿、销售赠送和运营修正。

目标规则：手动发放必须写 `CreditLedgerEntry`，并写审计记录。审计 metadata 至少能关联操作人、原因、目标账户、请求 ID 和创建时间。当前没有手动发放 route、页面或独立 audit log。

## 查询和展示

客户控制台展示余额、购买记录、扣费记录、退款或修正记录、Redact 用量记录和任务状态。

内部管理后台目标展示用户和账户余额、账本记录、用量记录、手动发放记录、支付订单、供应商交易号、入账状态和回调错误摘要。当前展示范围以 `../../packages/contracts/openapi.internal.yaml` 为准。

客户控制台和内部管理后台内部查询端点以 `../../packages/contracts/openapi.internal.yaml` 和 [console-api.md](../contracts/console-api.md) 为准；这些内部后台路径不进入 `../../packages/contracts/openapi.yaml`。

## 数据处理

默认记录计费、审计和排查所需的 ID、来源、幂等键、余额变化、操作人和时间戳。

不得记录：

- 原始 API Key
- 客户原始文件内容
- 原始提取文本
- 支付账户敏感凭证

## 相关文档

- [console-api.md](../contracts/console-api.md)
- [invariants.md](../architecture/invariants.md)
- [api-gateway-job-flow.md](./api-gateway-job-flow.md)
- [data-model.md](./data-model.md)

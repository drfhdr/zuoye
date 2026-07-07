# 0004 - Worker 数据边界与计费写入

## Decision

结论见 ../decision-log.md（D024），写入边界规则同时在 ../../architecture/invariants.md 锁定。内部共享形状（job 行子集、worker result 和 settlement input）的机器源头是 `../../../packages/contracts/schemas/internal/`，与对外 `openapi.yaml` 分开维护。

## Context

当前目标是 TypeScript（web/api）加 Python（worker/engine/adapter）的双语栈，DB 是 Postgres。改前的设计里 Python worker 直接写 `UsageRecord` 和 `CreditLedgerEntry`（见 [api-gateway-job-flow.md](../../designs/api-gateway-job-flow.md) 和 [billing-credit-ledger.md](../../designs/billing-credit-ledger.md)）。

这把最敏感的金额逻辑（幂等、余额快照、单一 writer，见 [billing-credit-ledger.md](../../designs/billing-credit-ledger.md)）放到两种语言里各写一遍，也让 Python 侧的数据库表面扩大到账本。同时内部 api↔worker 接缝只有散文描述，Drizzle schema 和 Python 的视图会悄悄漂移，没有机器校验。

## Options

- Option A: worker 写入范围是 job 行；用量和账本由 apps/api 写；内部共享形状进 contracts。
- Option B: 维持 worker 直接写用量和账本（双语各写一份金额逻辑）。
- Option C: worker 完全不碰 DB，连领取 job 也通过 api 端点。

## Chosen Reason

选 Option A：

- 金额逻辑集中在一种语言、一个 writer 里，降低重复实现和出错面。
- Python 侧 DB 表面缩到 job 一张表，跨语言数据层最小。
- 保留 Postgres-as-queue 的轮询领取（Option C 会把 api 拖进轮询循环，失去 SKIP LOCKED 的简洁）。
- 把内部共享形状放进 contracts，延续“contracts 是跨 TS 和 Python 事实源”的定位，范围从对外 API 扩展到内部接缝。

## Consequences

好处：

- `CreditLedgerEntry` 的单一 writer、幂等和余额快照只在 `apps/api` 实现一次。
- worker 是接近无状态的文档处理器：领 job、脱敏、写输出、置终态。
- 内部 job 行子集、worker result 和 settlement input 有共同 JSON Schema，TS 与 Python 不再各自发明字段。

限制：

- job 完成后需要一个 apps/api 侧的计费步骤（由 job 终态触发或轮询），多一跳。
- `UsageRecord` 和账本的写入时机仍受额度换算规则影响，但写入位置已定。

## Follow-up

- 在 [api-gateway-job-flow.md](../../designs/api-gateway-job-flow.md)、[billing-credit-ledger.md](../../designs/billing-credit-ledger.md)、[data-model.md](../../designs/data-model.md) 和 [module-ownership.md](../../architecture/module-ownership.md) 落实写入边界。
- 在 `packages/contracts` 增加内部共享形状的 JSON Schema（job 行子集、worker result、settlement input），并在 [api-overview.md](../../contracts/api-overview.md) 标明它与外部 OpenAPI 分开。
- apps/api 侧计费步骤的触发方式（完成事件 vs 轮询）在实现时定。

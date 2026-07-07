# 0006 - 结算与生命周期维护循环

## Decision

结论见 ../decision-log.md（D035）。机制细节以 [api-gateway-job-flow.md](../../designs/api-gateway-job-flow.md) 和 [billing-credit-ledger.md](../../designs/billing-credit-ledger.md) 为准。

## Context

0004 把用量和账本写入锁定在 `apps/api`，但把结算触发方式（完成事件 vs 轮询）留到实现时定。初始 skeleton 选择了读触发：`GET`/`download` 观察到终态 job 时结算，console/admin 列表接口再做无标记的全量补扫。

这个模型有三个问题：结算时机取决于客户行为，没人轮询的 job 长期不产生用量事实；补扫没有"已结算"标记，每次页面加载都重扫同样的终态 job；等真实扣费接入后，"客户不来看就不扣钱"在商业上不成立。同时 `expired` 状态在枚举和状态机文档里存在，但没有任何组件执行 `completed -> expired` 转换；幂等记录过期行没有清理路径；毒 job（worker 反复崩溃）没有重试上限。这些都是时间驱动的状态变化，需要一个明确的拥有者。

## Options

- Option A: `apps/api` 进程内维护循环，按 `settled_at IS NULL` 扫描逐 job 事务结算，同一循环执行 expired 转换、毒 job 判定和幂等清理；单 job 读保留即时结算。
- Option B: 维持读触发加列表补扫（现状）。
- Option C: Postgres LISTEN/NOTIFY，worker 写终态时通知 API 即时结算。
- Option D: worker 完成时回调 API 内部端点触发结算。

## Chosen Reason

选 Option A：

- 结算时机不再依赖客户行为；循环间隔内必然入账，扣费接入后语义完整。
- 与 worker 的 Postgres-as-queue 完全对称（`FOR UPDATE SKIP LOCKED` + 标记列），不引入新基础设施，多实例部署天然安全。
- Option C 的 NOTIFY 在进程重启时会丢通知，仍然需要扫描兜底——兜底本身就是 Option A，NOTIFY 只是低延迟优化，现阶段不值得。
- Option D 给 worker 增加对 API 的运行时依赖和一条内部认证链路，0004 已经为了避免这类耦合选择了 worker 直连 DB。
- 单 job `GET`/`download` 保留即时结算是 O(1) 幂等操作，让轮询方看到的数据零延迟，与循环互补。

循环执行顺序固定为先结算后过期：completed job 先以 completed 入账，再转 expired，避免用量事实记错状态。

## Consequences

好处：

- console/admin 列表接口变成纯读；结算路径只有两条（循环 + 单 job 读），都以 `settled_at` 收敛。
- `expired` 成为真实状态转换，`GET`、`download` 和 status 过滤讲同一个故事。
- 毒 job 上限（`attempt_count >= 3` 且锁过期判 failed）和幂等记录清理有了明确拥有者。

限制与成本：

- 循环间隔（默认 30 秒）内，未被轮询的终态 job 的用量事实有延迟；测试环境用更短间隔覆盖。
- `redaction_job` 增加 `settled_at` 列；循环逻辑与 API 同进程，API 停止时结算也停止（当前部署形态下可接受，独立化留到有真实规模需求时）。

## Follow-up

- 扣费策略配置和试用额度发放落地时，在 create 路径实现准入 gate（余额可负、结算永远成功的语义已在 D035 锁定）。
- CloudBase Run 多实例部署前，确认循环的 SKIP LOCKED 行为和实例数假设。
- 若结算量增长到循环批量不够用，再评估把维护循环拆成独立部署单元。

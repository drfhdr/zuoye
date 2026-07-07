# 内部管理后台（Admin）

内部管理后台是 ModeIO 内部管理界面，用于运营、排查、额度处理和审计。它位于 `apps/web` 的 `/admin` 区域。

## 范围

目标能力：

- 查看账户、API Key 元数据、Redact job、用量记录和额度账本；
- 排查失败任务；
- 手动发放或修正额度；
- 查看支付、账本和关键审计记录。

## 硬边界

- `/admin` 只有 ModeIO 内部人员可访问。
- 内部管理后台的数据与写入边界见 [../architecture/invariants.md](../architecture/invariants.md)。

## 目标页面

- Overview：近期账户、Redact job、失败任务和额度异常。
- Accounts / API Keys：账户状态、余额、Key metadata 和最近活动。
- Redact Jobs：任务状态、输入元数据、错误、warning 和时间线。
- Usage / Credit Ledger：用量事实、余额变化、来源、幂等键和原因。
- Manual Grants / Payments / Audit Log：手动额度处理、支付对账和关键操作审计。

## 当前边界

当前 web 是第一版产品骨架：运营概览、账户列表与详情、密钥、任务、用量和账本的全域只读视图已可用；已实现状态见 [../current-state.md](../current-state.md)。手动发放、支付对账和审计日志处于目标能力层，尚未进入当前 internal API contract。界面设计语言基线见 [web-design.md](./web-design.md)。

字段级细节以 `../../packages/contracts/openapi.internal.yaml`、[console-api.md](../contracts/console-api.md)、[data-model.md](../designs/data-model.md) 和 [billing-credit-ledger.md](../designs/billing-credit-ledger.md) 为准，不在本产品文档重复维护。

## 后端接口边界

内部管理后台使用 `apps/api` 的 `/admin/*` 后台管理接口。当前 public OpenAPI 不包含内部管理后台路径；内部 API contract 见 `../../packages/contracts/openapi.internal.yaml` 和 [console-api.md](../contracts/console-api.md)。

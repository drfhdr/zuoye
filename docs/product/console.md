# 客户控制台（Console）

## 范围

客户控制台负责账户、API Key、额度、计费、用量、任务历史和接入引导。

目标能力包括自助注册、创建 API Key、购买额度、查看用量和接入 API 或 adapters。

Account 是用户可见的计费空间；tenant 是内部数据隔离边界；UsageRecord 记录操作事实，CreditLedgerEntry 记录余额变化。

内部 API contract 见 `../../packages/contracts/openapi.internal.yaml` 和 [console-api.md](../contracts/console-api.md)。前端主路径读取 `apps/api` 的客户控制台和内部管理后台 API，不直接依赖数据库表。

## 目标页面

- Overview：额度余额、最近用量、最近脱敏任务和接入入口。
- API Keys：创建、查看、停用和轮换 API Key。
- Usage：查看 Redaction 任务和用量事实。
- Billing：购买额度、查看购买记录、用量扣费和支付凭证。
- Integrations：直接 API、Dify adapter 和后续 adapters 的接入引导。

## 当前边界

当前 web 是第一版产品骨架：概览、任务列表与详情（含下载）、API Key 创建/停用、用量图表、额度账本和接入引导已可用；已实现状态见 [../current-state.md](../current-state.md)。登录、支付、购买记录、手动发放和高级筛选处于目标能力层，尚未进入当前 internal API contract。

界面设计语言基线见 [web-design.md](./web-design.md)。

## 数据边界

客户控制台的数据与展示边界见 [../architecture/invariants.md](../architecture/invariants.md)。

# apps/web

ModeIO 客户控制台和内部管理后台共用一个 web app（Next.js App Router，中文界面）。

当前实现是第一版产品骨架：Server Components 读取本地真实 `apps/api` 的 `/console`、`/admin` 端点渲染产品页面，API Key 创建/停用经 Server Actions 写回。设计规格见 [web-design.md](../../docs/product/web-design.md)，页面功能范围见 [console.md](../../docs/product/console.md) 和 [admin-console.md](../../docs/product/admin-console.md)。

## 结构

- `app/console/`：概览、API Keys、Redaction 任务列表/详情、用量、额度账本、接入引导。
- `app/admin/`：运营概览、账户列表/详情、API Keys、任务、用量、账本（带 account 归属列）。
- `app/globals.css`：设计 token（web-design.md 的 `:root` 块）+ 基础样式；组件样式在各自 `*.module.css`，只消费 `var(--*)` 变量（`npm run check:boundaries` 强制）。
- `src/api-client/`：类型化 client——`types.ts` 手写镜像 internal OpenAPI、`http.ts` 请求与错误模型、`console.ts`/`admin.ts` 读取、`actions.ts` Server Actions。
- `src/components/ui/`：设计规格的组件配方实现；`src/components/domain/`：业务组件；`src/components/shell/`：侧边栏壳层。

## 边界

客户控制台 / 内部管理后台通过 `apps/api` 读写，不直连 Postgres 或对象存储，不绕过额度账本改余额，不展示完整 API Key 或客户原始文件。Session、staff role 和审计边界见 [invariants.md](../../docs/architecture/invariants.md)；模块责任见 [module-ownership.md](../../docs/architecture/module-ownership.md)。

页面主路径读取真实 API，不使用 mock 数据。

## 本地运行

Terminal 1:

```bash
./scripts/dev
```

Terminal 2:

```bash
npm run web:dev
```

打开 `http://localhost:3000/console` 或 `http://localhost:3000/admin`。

## 本地数据

干净数据库只有基础 dev account、API Key 和初始额度入账；`npm run dev:seed` 生成覆盖 completed/failed/expired 三种终态、日期铺满近一周的 demo 任务，让每个页面都有可看的数据。schema 变化后先 `npm run dev:reset`。

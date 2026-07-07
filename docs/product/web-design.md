# Web 设计规格

ModeIO 是面向中国大陆企业开发者的私有 API 平台（首个能力：文档脱敏）。`apps/web` 承载客户控制台 `/console` 和内部管理后台 `/admin`，界面中文为主，核心任务是让密钥管理、任务监控、用量账单一眼可读可信。

本页是界面实现的唯一设计事实源：**只使用本页定义的 token 和规则，不发明新颜色、新字号、新间距**；规格没覆盖的场景先补本页再实现。功能范围以 [console.md](./console.md) 和 [admin-console.md](./admin-console.md) 为准。设计语言参考 Exa dashboard 2026-01 快照（登记见 [source-index.md](../records/source-index.md) S013），已按中文界面与可访问性做本地化修正，见文末差异说明。

## 设计原则

- 白底黑字、单一品牌蓝：蓝色只承载交互（主按钮、链接、选中态、图表），每屏至多一个蓝色主操作；转化类动作（充值、绑定支付）用黑底白字。
- 亮暗分治：配置与阅读内容用浅色面，开发者产物（代码、JSON、原始响应）用深色面板。
- 技术内容一律等宽：API key、job ID、金额、代码、端点路径用 `--font-mono`，数字列启用 `tabular-nums`。
- 层级靠字号、留白和灰度，不靠描边和装饰；表格无斑马纹、无竖线。

## Design tokens

以下变量块是规范值本体，实现时整体复制进 `apps/web/app/globals.css` 的 `:root`；第一版不做暗色主题（`--color-panel` 是组件级深色面板，不是主题）。

```css
:root {
  /* 表面与文字 */
  --color-bg: #ffffff;            /* 主内容区背景 */
  --color-bg-subtle: #f9f9f9;     /* 页面级浅灰底、次级容器 */
  --color-bg-sidebar: #fdfdfd;    /* 侧边栏背景 */
  --color-bg-selected: #eef2fe;   /* 导航/tab 选中底色 */
  --color-bg-code-inline: #eef8ff;/* 行内等宽内容（key 掩码）底色 */
  --color-panel: #1e1e1e;         /* 深色输出面板背景 */
  --color-border: #e5e8ee;        /* 全部 1px 边框与分隔线 */
  --color-text: #18181b;          /* 标题与正文 */
  --color-text-secondary: #52525b;/* 说明文字、表头 */
  --color-text-muted: #6b7280;    /* 12px 辅助文字下限色（4.5:1 达标） */
  --color-text-on-dark: #f4f4f5;  /* 深色面板上的文字 */
  --color-code-comment: #9ca3af;  /* 深色代码块注释 */
  --color-code-keyword: #60a5fa;  /* 深色代码块关键字 */
  --color-code-string: #86efac;   /* 深色代码块字符串 */
  --color-code-number: #fbbf24;   /* 深色代码块数字 */

  /* 交互与语义（状态色只用于状态，不做装饰） */
  --color-primary: #1e40ed;       /* 品牌蓝：主按钮、链接、选中态 */
  --color-primary-hover: #1a38d4;
  --color-cta: #000000;           /* 转化动作按钮（充值、绑定支付、模态主按钮） */
  --color-chart: #1a86f1;         /* 图表数据色 */
  --color-success: #15803d;  --color-success-bg: #e8f5ee;
  --color-warning: #92400e;  --color-warning-bg: #fbf3e4;
  --color-danger:  #b91c1c;  --color-danger-bg:  #fdecec;

  /* 字体（西文栈必须在 CJK 前；中文走系统字体，不加载中文 webfont） */
  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
    "Helvetica Neue", Arial, "PingFang SC", "Hiragino Sans GB",
    "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  --font-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo,
    Consolas, "Liberation Mono", monospace;

  /* 字号/行高（行高 = 字号 + 8） */
  --text-xs: 12px;  --leading-xs: 20px;   /* 辅助文字、徽章、表格元信息 */
  --text-sm: 14px;  --leading-sm: 22px;   /* 基准：正文、表格、表单、导航 */
  --text-md: 16px;  --leading-md: 24px;   /* 强调正文、卡片标题、模态正文 */
  --text-lg: 20px;  --leading-lg: 28px;   /* 区块小节标题 */
  --text-display: 32px; --leading-display: 40px; /* 页面大标题 */

  /* 间距（4px 网格封闭刻度，禁止刻度外像素值） */
  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px;

  /* 圆角 */
  --radius-sm: 6px;   /* 行内代码块、checkbox */
  --radius-md: 8px;   /* 按钮、输入框、tab、表格容器 */
  --radius-lg: 12px;  /* 卡片、模态、toast */
  --radius-full: 999px; /* 徽章、toggle */

  /* 布局 */
  --sidebar-width: 280px;
  --content-padding: 32px;
  --content-max-width: 1440px;
  --breakpoint-shell-narrow: 1024px;

  /* 海拔与层级（平面为主，阴影只给浮层） */
  --shadow-overlay: 0 8px 24px rgba(24, 24, 27, 0.12);
  --z-dropdown: 100; --z-modal: 200; --z-toast: 300;
}
```

## 排版规则

- 全局 `font-family: var(--font-sans)`；`font-variant-numeric: tabular-nums` 全局开启。
- 中文字重只用 400（正文）、500（表头/次强调）、600（标题）；禁用 300 和 700+（PingFang 无 700，Windows 上 500 可能落回 400，所以层级必须同时有字号或颜色差异兜底）。
- 中文正文不设 `letter-spacing`；单页面字号不超过 3 档（display + 正文 + 辅助）。
- 行内等宽内容（key、ID）字号用 `0.93em` 配 `--color-bg-code-inline` 底色、`--radius-sm` 圆角、水平 `--space-2` 内边距。

## 布局

- 两栏骨架：固定左侧栏 `--sidebar-width`（背景 `--color-bg-sidebar`，右侧 1px `--color-border`）+ 主内容区（背景 `--color-bg`，内边距 `--content-padding`，最大宽 `--content-max-width`）。
- 侧栏结构从上到下：账户上下文区（高 64px）→ 分组导航 → 底部用户菜单。导航分组标题用 `--text-xs`/`--color-text-muted`，组间距 `--space-10`；导航项高 40px、图标 16px、图标文字间距 `--space-3`，选中项整行 `--color-bg-selected` 底 + `--radius-md` 圆角 + `--color-primary` 文字；外链项在行尾加右上箭头图标。
- 页面节奏：`--text-display` 大标题 → `--space-4` → `--text-md`/`--color-text-secondary` 一句副标题 → `--space-10` → 内容（tab/卡片/表格）。
- `/admin` 与 `/console` 共用同一套骨架与组件；admin 表格追加 account 归属列，侧栏顶部呈现管理上下文。
- 窄屏断点：`--breakpoint-shell-narrow`（1024px）以下，骨架切换为单列，侧栏变为顶部紧凑导航区，不再占用固定左列、不再 `height: 100vh`，品牌区、导航组和上下文说明在顶部区域内自然换行。
- 窄屏页面不得产生 viewport 级横向滚动；宽表格、代码块和长等宽内容只能在自身容器内横向滚动。标题区操作、胶囊筛选器和指标卡必须换行或压缩到容器宽度内。
- CSS 自定义属性不能直接用于媒体查询；实现媒体查询时使用与 `--breakpoint-shell-narrow` 相同的数值，并在注释中标明对应 token。

## 组件配方

**按钮**（高 40px，圆角 `--radius-md`，水平内边距 `--space-4`，字号 `--text-sm`/500）
- 变体：primary（`--color-primary` 底白字，页面级主操作）；cta（`--color-cta` 底白字，转化动作与模态主按钮，模态内全宽）；secondary（白底 1px `--color-border` 描边深灰字，其余一切操作）；danger 仅用 secondary 形态 + `--color-danger` 文字。
- 状态五态齐全：hover（primary 用 `--color-primary-hover`，secondary 底变 `--color-bg-subtle`）、focus（2px `--color-primary` 外环，禁止移除）、active、disabled（透明度 0.45 且 `cursor: not-allowed`）、loading（文字替换为加载文案）。

**输入与表单行**
- 输入框高 42px，圆角 `--radius-md`，1px `--color-border`，focus 态边框变 `--color-primary`；placeholder 写默认值或示例。
- 设置类表单用行式布局：左列「`--text-md`/500 标签 + `--space-1` + `--text-xs` 灰色说明」，右列控件右对齐宽 330px；行间距 `--space-10`；toggle 开启后子字段左缩进 `--space-5` 渐进披露。
- 校验错误：输入框边框变 `--color-danger` + 下方 `--text-xs` 红色文字说明，禁止只变色不给文字。

**表格**（列表页核心组件）
- 白底容器 1px `--color-border` 圆角 `--radius-md`；表头高 44px、`--text-sm`/500/`--color-text-secondary`、浅灰底 `--color-bg-subtle`；数据行高 44px（密集列表）或 64px（含操作的宽松列表），行间 1px 分隔线，单元格水平内边距 `--space-4`。
- 长文本截断省略；ID/key/金额列用 `--font-mono`；行尾放图标操作；筛选器（下拉 + 日期范围）置于表格容器右上方。
- 三态齐备：空态（表体内居中一行 `--color-text-muted` 说明 + 主操作按钮）、加载骨架、错误提示。

**徽章 Badge**（任务状态、账单状态）
- `--text-xs`/500、`--radius-full`、水平 `--space-2` 内边距，语义色文字 + 对应 `-bg` 底色；映射：completed/已入账 → success，queued/processing/pending → warning，failed/unsupported → danger，expired → 灰（`--color-text-muted` + `--color-bg-subtle`）。徽章必须有文字，不用纯色点。

**模态**（创建/确认类操作）
- 居中宽 560px、圆角 `--radius-lg`、内边距 `--space-8`、遮罩 `rgba(0,0,0,0.2)`；结构：`--text-lg`/600 标题 + 右上关闭图标 → 一段 `--text-md` 说明 → 单一输入 → 全宽 cta 按钮。内容极度聚焦，一个模态只办一件事。
- 密钥流程固定三步：创建模态 → 成功态一次性明文回显（`--font-mono` 只读输入框 + 复制按钮 + 「仅显示一次」警示）→ 列表中掩码显示（前缀可见 + 圆点，`--color-bg-code-inline` 底）。

**Toast**（右下角，宽 380px）
- 白底、圆角 `--radius-lg`、`--shadow-overlay`；左侧 24px 语义色圆形图标，贴底 4px 同色进度条自动消失；错误 toast 不自动消失。数据缺口用 info toast 说明实际展示区间，不阻断页面。

**Tabs**
- 页内视图切换用下划线式：`--text-md`，选中态 `--color-primary` 文字 + 底部 2px 同色下划线，tab 组底部 1px 全宽分隔线。
- 同页并列资源切换用胶囊式：高 40px 圆角 `--radius-md`，选中态白底 + 1px `--color-primary` 描边 + 蓝字。

**指标卡**（Usage/Overview）
- 白底 1px 边框、圆角 `--radius-lg`、内边距 `--space-6`；结构：`--text-md` 标题（可点击钻取时尾随箭头）→ 40px/600 大数字 → `--color-chart` 迷你柱状图（无网格线，hover 出 tooltip）。钻取详情页遵循「返回链接 → KPI 三卡 → 大图」模板。

**深色输出面板**（job 详情、接入引导的代码区）
- 背景 `--color-panel`、文字 `--color-text-on-dark`、内边距 `--space-6`；顶部 Visual/JSON 切换 + 等宽响应耗时；代码块 `--font-mono` 14px、语法高亮、右上角复制按钮；多语言示例用语言 tab（curl/Python/JS）+ 安装提示条，示例内 API key 一律打码。

**日期范围选择器**（Usage/Ledger/Jobs 筛选）
- 触发器为 secondary 按钮样式显示当前范围；popover 含快捷预设列（今天/近 7 天/近 30 天/本月/今年）+ 双月日历 + 清除/应用按钮；选中区间端点实心 `--color-primary`、区间 `--color-bg-selected`。

## 禁令

- 禁止本页 token 之外的颜色、字号、间距、圆角值；禁止 `bg-[#...]` 式任意值。
- 禁止渐变、玻璃拟态、装饰性彩色背景、emoji 图标。
- 中文文本禁止衬线字体和斜体。
- 状态只用颜色表达是错误的：徽章、错误、成功必须文字 + 颜色并存。
- 禁止移除或弱化 focus 可见环；禁止用透明度冒充 disabled 之外的状态。
- 数据视图不留白屏：空态、加载态、错误态三态必须实现。
- 蓝色不做大面积背景；黑色按钮只给转化动作，一页至多一个。

## 实现与验证

- Token 落地为 `apps/web/app/globals.css` 的 `:root` 变量，组件只消费变量；改 token 先改本页再改代码。`npm run check:boundaries` 强制 web 样式文件（globals.css 除外）不得出现 hex 色值。
- 第一版实现的降级（零依赖约束下）：代码块采用关键字、字符串、注释和数字四类的轻量着色，不引入完整语法高亮库。`MiniBarChart` 使用即时显示、token 化样式的自绘 tooltip，不依赖 SVG 原生 `title`。
- 实现后自查清单：全部颜色/间距/圆角走变量且间距在 4px 网格上；交互组件五态齐全；数据视图三态齐全；正文文字对比度 ≥ 4.5:1；数字列 tabular-nums；key/ID/金额为等宽；中文行高 = 字号 + 8。

## 与参考对象的差异

- Exa 用衬线大标题建立品牌识别；中文界面弃用衬线（宋体类屏显发虚、国内三大设计体系均为纯无衬线），改用无衬线 600 字重 + 字号层级表达。
- 辅助灰按 WCAG AA 加深（参考原值约 #8a93a6，本规格 `--color-text-muted: #6b7280`）。
- AI 聊天助手、Onboarding Checklist、团队成员管理界面不实现（RBAC 见 decision-log D011）；搜索/爬取领域功能只取布局形态不取语义。

## 附录：参考快照

精选 22 张 Exa 界面截图存于 `docs/assets/design-refs/exa-2026-01/`（冻结快照只增不改；更换参考对象时新建带日期目录并追加 source-index 条目）。页面对应关系：

| ModeIO 页面 | 参考截图（编号） |
|---|---|
| Overview | [06](../assets/design-refs/exa-2026-01/06-dashboard-home-sidebar.png)、[12](../assets/design-refs/exa-2026-01/12-dashboard-home-get-started.png) |
| API Keys 全流程 | [54](../assets/design-refs/exa-2026-01/54-api-keys-page.png)、[56](../assets/design-refs/exa-2026-01/56-api-key-create-modal.png)、[58](../assets/design-refs/exa-2026-01/58-api-key-secret-once.png)、[59](../assets/design-refs/exa-2026-01/59-api-keys-list-masked.png) |
| Redaction jobs 列表 | [36](../assets/design-refs/exa-2026-01/36-async-task-tabs.png)、[37](../assets/design-refs/exa-2026-01/37-task-table-empty.png)、[38](../assets/design-refs/exa-2026-01/38-task-table-rows.png) |
| Job 详情 / 试跑 | [30](../assets/design-refs/exa-2026-01/30-playground-form-output-layout.png)、[32](../assets/design-refs/exa-2026-01/32-form-toggles-empty-state.png)、[15](../assets/design-refs/exa-2026-01/15-output-result-cards-toasts.png)、[18](../assets/design-refs/exa-2026-01/18-output-json-view.png) |
| Usage | [42](../assets/design-refs/exa-2026-01/42-usage-activity-cards.png)、[44](../assets/design-refs/exa-2026-01/44-date-range-picker.png)、[48](../assets/design-refs/exa-2026-01/48-usage-drilldown-kpi.png) |
| Ledger / 充值目标形态 | [43](../assets/design-refs/exa-2026-01/43-usage-spend-table-invoices.png)、[49](../assets/design-refs/exa-2026-01/49-billing-balance-topup.png)、[50](../assets/design-refs/exa-2026-01/50-billing-add-funds-modal.png) |
| Integrations | [33](../assets/design-refs/exa-2026-01/33-code-panel-multilang.png) |
| 登录（Better Auth 后） | [89](../assets/design-refs/exa-2026-01/89-auth-sign-in.png) |
| 账户设置（后续） | [72](../assets/design-refs/exa-2026-01/72-team-settings-page.png) |

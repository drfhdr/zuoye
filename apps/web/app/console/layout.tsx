import type { ReactNode } from "react";

import { AppShell } from "@/src/components/shell/app-shell";
import { consoleNavGroups } from "@/src/components/shell/navigation";

export const dynamic = "force-dynamic";

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      title="客户控制台"
      contextNote="本地开发环境：会话固定为 acct_dev，数据来自 apps/api 的 /console 接口。"
      navGroups={consoleNavGroups}
    >
      {children}
    </AppShell>
  );
}

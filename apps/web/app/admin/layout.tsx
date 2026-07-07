import type { ReactNode } from "react";

import { AppShell } from "@/src/components/shell/app-shell";
import { adminNavGroups } from "@/src/components/shell/navigation";

export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      title="内部管理后台"
      contextNote="仅 ModeIO 内部人员使用：请求在服务端附带 dev staff 标识，数据来自 /admin 接口。"
      navGroups={adminNavGroups}
    >
      {children}
    </AppShell>
  );
}

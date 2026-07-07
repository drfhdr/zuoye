import Link from "next/link";

import { EmptyState } from "@/src/components/ui/empty-state";

export default function AdminAccountNotFound() {
  return (
    <EmptyState
      message="账户不存在。"
      action={<Link href="/admin/accounts">返回账户列表</Link>}
    />
  );
}

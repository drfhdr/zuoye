import Link from "next/link";

import { EmptyState } from "@/src/components/ui/empty-state";

export default function AdminJobNotFound() {
  return (
    <EmptyState
      message="任务不存在。"
      action={<Link href="/admin/redaction-jobs">返回任务列表</Link>}
    />
  );
}

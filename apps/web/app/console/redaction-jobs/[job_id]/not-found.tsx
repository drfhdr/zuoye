import Link from "next/link";

import { EmptyState } from "@/src/components/ui/empty-state";

export default function ConsoleJobNotFound() {
  return (
    <EmptyState
      message="任务不存在，或不属于当前账户。"
      action={<Link href="/console/redaction-jobs">返回任务列表</Link>}
    />
  );
}

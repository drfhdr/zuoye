import Link from "next/link";

import { getConsoleRedactionJobs } from "@/src/api-client/console";
import { JobTable } from "@/src/components/domain/job/job-table";
import { CursorPagination } from "@/src/components/ui/cursor-pagination";
import { PageHeader } from "@/src/components/ui/page-header";
import { SegmentedLink } from "@/src/components/ui/segmented-link";
import { buildCursorListHref, parseListLimitParam } from "@/src/lib/list-query";
import {
  parseRedactionStatusFilter,
  REDACTION_STATUS_FILTERS
} from "@/src/lib/redaction-status-filters";

export const dynamic = "force-dynamic";

export default async function ConsoleRedactionJobsPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string; cursor?: string; limit?: string }>;
}) {
  const { status: rawStatus, cursor, limit: rawLimit } = await searchParams;
  const status = parseRedactionStatusFilter(rawStatus);
  const limit = parseListLimitParam(rawLimit);
  const jobs = await getConsoleRedactionJobs({ status, cursor, limit });
  const basePath = "/console/redaction-jobs";
  const nextHref = jobs.next_cursor
    ? buildCursorListHref(basePath, { status, cursor: jobs.next_cursor, limit })
    : null;

  return (
    <div className="page-stack">
      <PageHeader
        title="Redaction 任务"
        description="每页最多 100 条任务；任务由你的应用经 Redaction API 创建。"
      />
      <JobTable
        rows={jobs.items}
        detailBasePath={basePath}
        toolbar={
          <SegmentedLink
            items={REDACTION_STATUS_FILTERS.map((filter) => ({
              label: filter.label,
              href: buildCursorListHref(basePath, { status: filter.value, limit }),
              active: status === filter.value
            }))}
          />
        }
        footer={nextHref ? <CursorPagination nextHref={nextHref} /> : undefined}
        emptyMessage={
          status ? "该状态下没有任务。" : "还没有任务；接入 Redaction API 后会出现在这里。"
        }
        emptyAction={<Link href="/console/integrations/dify-redact">查看接入引导</Link>}
      />
    </div>
  );
}

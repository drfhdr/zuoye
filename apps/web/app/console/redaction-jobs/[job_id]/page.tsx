import { notFound } from "next/navigation";

import { getConsoleRedactionJob } from "@/src/api-client/console";
import { DownloadCard } from "@/src/components/domain/job/download-card";
import { JobDetailSections } from "@/src/components/domain/job/job-detail-sections";
import { PageHeader } from "@/src/components/ui/page-header";

export const dynamic = "force-dynamic";

export default async function ConsoleRedactionJobDetailPage({
  params
}: {
  params: Promise<{ job_id: string }>;
}) {
  const { job_id: jobId } = await params;
  const job = await getConsoleRedactionJob(jobId);

  if (!job) {
    notFound();
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="任务详情"
        backHref="/console/redaction-jobs"
        backLabel="返回任务列表"
      />
      <JobDetailSections job={job} />
      <DownloadCard job={job} />
    </div>
  );
}

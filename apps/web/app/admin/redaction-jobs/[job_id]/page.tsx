import { notFound } from "next/navigation";

import { getAdminRedactionJob } from "@/src/api-client/admin";
import { DownloadCard } from "@/src/components/domain/job/download-card";
import { JobDetailSections } from "@/src/components/domain/job/job-detail-sections";
import { PageHeader } from "@/src/components/ui/page-header";

export const dynamic = "force-dynamic";

export default async function AdminRedactionJobDetailPage({
  params
}: {
  params: Promise<{ job_id: string }>;
}) {
  const { job_id: jobId } = await params;
  const job = await getAdminRedactionJob(jobId);

  if (!job) {
    notFound();
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="任务详情"
        backHref="/admin/redaction-jobs"
        backLabel="返回任务列表"
      />
      <JobDetailSections job={job} />
      <DownloadCard job={job} />
    </div>
  );
}

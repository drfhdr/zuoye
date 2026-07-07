import Link from "next/link";

import { getAdminOverview } from "@/src/api-client/admin";
import { JobTable } from "@/src/components/domain/job/job-table";
import { LedgerTable } from "@/src/components/domain/ledger/ledger-table";
import { MetricCard } from "@/src/components/ui/metric-card";
import { PageHeader } from "@/src/components/ui/page-header";

import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const overview = await getAdminOverview();

  return (
    <div className="page-stack">
      <PageHeader title="运营概览" description="全部账户的任务、失败与额度变动一览。" />

      <div className={styles.metrics}>
        <MetricCard
          title="账户总数"
          value={String(overview.accounts.total_count)}
          hint={`其中正常 ${overview.accounts.active_count} 个`}
          href="/admin/accounts"
        />
        <MetricCard
          title="近期任务"
          value={String(overview.redact.recent_job_count)}
          href="/admin/redaction-jobs"
        />
        <MetricCard
          title="近期失败任务"
          value={String(overview.redact.failed_job_count)}
          href="/admin/redaction-jobs?status=failed"
        />
      </div>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h3 className={styles.sectionTitle}>最近任务</h3>
          <Link href="/admin/redaction-jobs">查看全部</Link>
        </div>
        <JobTable
          rows={overview.recent_jobs}
          detailBasePath="/admin/redaction-jobs"
          withAccountColumns
          emptyMessage="暂无任务。"
        />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h3 className={styles.sectionTitle}>最近额度变动</h3>
          <Link href="/admin/ledger">查看全部</Link>
        </div>
        <LedgerTable rows={overview.recent_ledger_entries} withAccountColumn />
      </section>
    </div>
  );
}

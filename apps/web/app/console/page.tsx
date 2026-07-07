import Link from "next/link";

import { getConsoleOverview, getConsoleUsageSummary } from "@/src/api-client/console";
import { CreateKeyFlow } from "@/src/components/domain/api-key/create-key-flow";
import { JobTable } from "@/src/components/domain/job/job-table";
import { LedgerTable } from "@/src/components/domain/ledger/ledger-table";
import { MetricCard } from "@/src/components/ui/metric-card";
import { MiniBarChart } from "@/src/components/ui/mini-bar-chart";
import { PageHeader } from "@/src/components/ui/page-header";
import { formatCredits, formatDateTime } from "@/src/lib/format";

import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function ConsoleOverviewPage() {
  const [overview, summary] = await Promise.all([
    getConsoleOverview(),
    getConsoleUsageSummary({ days: 30 })
  ]);

  return (
    <div className="page-stack">
      <PageHeader
        title="概览"
        description={`账户 ${overview.account.account_id} 的额度、密钥与最近 Redaction 活动。`}
      />

      <div className={styles.metrics}>
        <MetricCard
          title="额度余额"
          value={formatCredits(overview.balance.credits)}
          hint="credits"
          href="/console/ledger"
        />
        <MetricCard
          title="启用中的 API Key"
          value={String(overview.api_keys.active_count)}
          hint={`最近使用 ${formatDateTime(overview.api_keys.last_used_at)}`}
          href="/console/api-keys"
        />
        <MetricCard
          title="近 30 天任务"
          value={String(summary.totals.jobs)}
          hint={
            overview.redact.failed_job_count > 0
              ? `其中失败 ${overview.redact.failed_job_count} 个`
              : undefined
          }
          href="/console/usage"
          chart={
            <MiniBarChart
              points={summary.days.map((day) => ({ label: day.date, value: day.jobs }))}
              ariaLabel="近 30 天每日任务数"
            />
          }
        />
      </div>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h3 className={styles.sectionTitle}>最近任务</h3>
          <Link href="/console/redaction-jobs">查看全部</Link>
        </div>
        <JobTable
          rows={overview.recent_jobs}
          detailBasePath="/console/redaction-jobs"
          emptyMessage="还没有任务；用 API Key 调用 Redaction API 后会出现在这里。"
          emptyAction={<Link href="/console/integrations/dify-redact">查看接入引导</Link>}
        />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h3 className={styles.sectionTitle}>最近额度变动</h3>
          <Link href="/console/ledger">查看全部</Link>
        </div>
        <LedgerTable rows={overview.recent_ledger_entries} />
      </section>

      <section className={styles.getStarted}>
        <div>
          <h3 className={styles.sectionTitle}>开始接入</h3>
          <p className={styles.getStartedText}>
            创建 API Key，然后按接入引导调用 Redaction API 或安装 Dify 插件。
          </p>
        </div>
        <div className={styles.getStartedActions}>
          <CreateKeyFlow />
          <Link href="/console/integrations/dify-redact">接入引导 →</Link>
        </div>
      </section>
    </div>
  );
}

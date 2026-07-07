import { notFound } from "next/navigation";

import { getAdminAccount } from "@/src/api-client/admin";
import { ApiKeyTable } from "@/src/components/domain/api-key/api-key-table";
import { JobTable } from "@/src/components/domain/job/job-table";
import { LedgerTable } from "@/src/components/domain/ledger/ledger-table";
import { AccountStatusBadge } from "@/src/components/domain/status-badge";
import { MetricCard } from "@/src/components/ui/metric-card";
import { PageHeader } from "@/src/components/ui/page-header";
import { formatCredits, formatDateTime } from "@/src/lib/format";

import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function AdminAccountDetailPage({
  params
}: {
  params: Promise<{ account_id: string }>;
}) {
  const { account_id: accountId } = await params;
  const detail = await getAdminAccount(accountId);

  if (!detail) {
    notFound();
  }

  return (
    <div className="page-stack">
      <PageHeader
        title={detail.account.account_id}
        description={`租户 ${detail.account.tenant_id} · Owner ${detail.account.owner_user_id} · 创建于 ${formatDateTime(detail.account.created_at)}`}
        backHref="/admin/accounts"
        backLabel="返回账户列表"
        actions={<AccountStatusBadge status={detail.account.status} />}
      />

      <div className={styles.metrics}>
        <MetricCard
          title="额度余额"
          value={formatCredits(detail.account.credit_balance)}
          hint="credits"
        />
      </div>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>API Keys</h3>
        <ApiKeyTable rows={detail.api_keys} />
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>最近任务</h3>
        <JobTable
          rows={detail.recent_jobs}
          detailBasePath="/admin/redaction-jobs"
          emptyMessage="该账户暂无任务。"
        />
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>最近额度变动</h3>
        <LedgerTable rows={detail.recent_ledger_entries} />
      </section>
    </div>
  );
}

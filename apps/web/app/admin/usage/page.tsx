import { getAdminUsage, getAdminUsageSummary } from "@/src/api-client/admin";
import { UsageTable } from "@/src/components/domain/usage/usage-table";
import { UsageSummaryMetrics } from "@/src/components/domain/usage/usage-summary-metrics";
import { PageHeader } from "@/src/components/ui/page-header";
import { SegmentedLink } from "@/src/components/ui/segmented-link";

export const dynamic = "force-dynamic";

export default async function AdminUsagePage({
  searchParams
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const { days: rawDays } = await searchParams;
  const days: 7 | 30 = rawDays === "7" ? 7 : 30;

  const [summary, usage] = await Promise.all([
    getAdminUsageSummary(days),
    getAdminUsage()
  ]);

  return (
    <div className="page-stack">
      <PageHeader
        title="用量"
        description="全部账户的用量事实（UTC 日界聚合，明细最近 100 条）。"
        actions={
          <SegmentedLink
            items={[
              { label: "近 7 天", href: "/admin/usage?days=7", active: days === 7 },
              { label: "近 30 天", href: "/admin/usage", active: days === 30 }
            ]}
          />
        }
      />

      <UsageSummaryMetrics prefix={`近 ${days} 天`} summary={summary} />

      <UsageTable rows={usage.items} withAccountColumns />
    </div>
  );
}

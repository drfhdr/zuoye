import { getConsoleUsage, getConsoleUsageSummary } from "@/src/api-client/console";
import { UsageTable } from "@/src/components/domain/usage/usage-table";
import { UsageSummaryMetrics } from "@/src/components/domain/usage/usage-summary-metrics";
import { DateRangePicker } from "@/src/components/ui/date-range-picker";
import { PageHeader } from "@/src/components/ui/page-header";
import { parseDateRangeSearchParams } from "@/src/lib/date-range";

export const dynamic = "force-dynamic";

export default async function ConsoleUsagePage({
  searchParams
}: {
  searchParams: Promise<{ days?: string; since?: string; until?: string }>;
}) {
  const params = await searchParams;
  const { days: rawDays } = params;
  const days: 7 | 30 = rawDays === "7" ? 7 : 30;
  const range = parseDateRangeSearchParams(params);
  const hasRange = Boolean(range.since || range.until);

  const [summary, usage] = await Promise.all([
    getConsoleUsageSummary({ days, range }),
    getConsoleUsage({ range })
  ]);
  const metricPrefix = hasRange ? "所选范围" : `近 ${summary.range.days} 天`;

  return (
    <div className="page-stack">
      <PageHeader
        title="用量"
        description="任务进入终态后生成的用量事实（UTC 日界聚合）。"
        actions={<DateRangePicker value={range} removeParamsOnApply={["days"]} />}
      />

      <UsageSummaryMetrics prefix={metricPrefix} summary={summary} />

      <UsageTable rows={usage.items} />
    </div>
  );
}

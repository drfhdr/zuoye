import type { ConsoleUsageSummary } from "@/src/api-client/types";
import { MetricCard } from "@/src/components/ui/metric-card";
import { MiniBarChart } from "@/src/components/ui/mini-bar-chart";
import { formatBytes } from "@/src/lib/format";

import styles from "./usage-summary-metrics.module.css";

type UsageSummaryMetricsProps = {
  prefix: string;
  summary: ConsoleUsageSummary;
};

export const UsageSummaryMetrics = ({ prefix, summary }: UsageSummaryMetricsProps) => (
  <div className={styles.metrics}>
    <MetricCard
      title={`${prefix}任务数`}
      value={String(summary.totals.jobs)}
      chart={
        <MiniBarChart
          points={summary.days.map((day) => ({
            label: day.date,
            value: day.jobs,
            valueLabel: String(day.jobs)
          }))}
          ariaLabel={`${prefix}每日任务数`}
        />
      }
    />
    <MetricCard
      title={`${prefix}输入量`}
      value={formatBytes(summary.totals.input_bytes)}
      chart={
        <MiniBarChart
          points={summary.days.map((day) => ({
            label: day.date,
            value: day.input_bytes,
            valueLabel: formatBytes(day.input_bytes)
          }))}
          ariaLabel={`${prefix}每日输入字节数`}
        />
      }
    />
  </div>
);

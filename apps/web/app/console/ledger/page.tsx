import { getConsoleLedger, getConsoleOverview } from "@/src/api-client/console";
import { LedgerTable } from "@/src/components/domain/ledger/ledger-table";
import { DateRangePicker } from "@/src/components/ui/date-range-picker";
import { MetricCard } from "@/src/components/ui/metric-card";
import { PageHeader } from "@/src/components/ui/page-header";
import { formatCredits } from "@/src/lib/format";
import { parseDateRangeSearchParams } from "@/src/lib/date-range";

import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function ConsoleLedgerPage({
  searchParams
}: {
  searchParams: Promise<{ since?: string; until?: string }>;
}) {
  const range = parseDateRangeSearchParams(await searchParams);
  const [overview, ledger] = await Promise.all([
    getConsoleOverview(),
    getConsoleLedger({ range })
  ]);

  return (
    <div className="page-stack">
      <PageHeader
        title="额度账本"
        description="余额的每一次变化都对应一条账本条目；余额是账本的结果。"
        actions={<DateRangePicker value={range} />}
      />
      <div className={styles.balanceRow}>
        <MetricCard
          title="当前余额"
          value={formatCredits(overview.balance.credits)}
          hint="credits"
        />
        <p className={styles.note}>在线充值渠道尚未开通；如需调整额度请联系 ModeIO。</p>
      </div>
      <LedgerTable rows={ledger.items} />
    </div>
  );
}

import { getAdminLedger } from "@/src/api-client/admin";
import { LedgerTable } from "@/src/components/domain/ledger/ledger-table";
import { PageHeader } from "@/src/components/ui/page-header";

export const dynamic = "force-dynamic";

export default async function AdminLedgerPage() {
  const ledger = await getAdminLedger();

  return (
    <div className="page-stack">
      <PageHeader
        title="额度账本"
        description="全部账户的额度变动记录，含来源与幂等键归属。"
      />
      <LedgerTable rows={ledger.items} withAccountColumn />
    </div>
  );
}

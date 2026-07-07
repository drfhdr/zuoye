import Link from "next/link";

import { getAdminAccounts } from "@/src/api-client/admin";
import type { AdminAccountSummary } from "@/src/api-client/types";
import { AccountStatusBadge } from "@/src/components/domain/status-badge";
import { InlineCode } from "@/src/components/ui/key-mask";
import { PageHeader } from "@/src/components/ui/page-header";
import { Table, type Column } from "@/src/components/ui/table";
import { formatCredits, formatDateTime } from "@/src/lib/format";

export const dynamic = "force-dynamic";

const columns: Column<AdminAccountSummary>[] = [
  {
    key: "account_id",
    header: "账户",
    mono: true,
    render: (row) => (
      <Link href={`/admin/accounts/${encodeURIComponent(row.account_id)}`}>
        <InlineCode>{row.account_id}</InlineCode>
      </Link>
    )
  },
  { key: "tenant_id", header: "租户", mono: true, render: (row) => row.tenant_id },
  { key: "owner_user_id", header: "Owner", mono: true, render: (row) => row.owner_user_id },
  {
    key: "status",
    header: "状态",
    render: (row) => <AccountStatusBadge status={row.status} />
  },
  {
    key: "credit_balance",
    header: "余额",
    align: "right",
    mono: true,
    render: (row) => formatCredits(row.credit_balance)
  },
  { key: "created_at", header: "创建时间", render: (row) => formatDateTime(row.created_at) }
];

export default async function AdminAccountsPage() {
  const accounts = await getAdminAccounts();

  return (
    <div className="page-stack">
      <PageHeader title="账户" description="全部账户的状态与余额。" />
      <Table
        columns={columns}
        rows={accounts.items}
        rowKey={(row) => row.account_id}
        empty={{ message: "暂无账户。" }}
      />
    </div>
  );
}

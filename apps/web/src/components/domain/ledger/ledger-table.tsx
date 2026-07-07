import type { ConsoleCreditLedgerEntry } from "../../../api-client/types";
import { formatCredits, formatDateTime, formatDelta } from "../../../lib/format";
import { InlineCode } from "../../ui/key-mask";
import { Table, type Column } from "../../ui/table";
import { LedgerEntryTypeBadge } from "../status-badge";

type LedgerRow = ConsoleCreditLedgerEntry & { account_id?: string };

type LedgerTableProps = {
  rows: LedgerRow[];
  withAccountColumn?: boolean;
};

export const LedgerTable = ({ rows, withAccountColumn = false }: LedgerTableProps) => {
  const columns: Column<LedgerRow>[] = [
    {
      key: "entry_type",
      header: "类型",
      render: (row) => <LedgerEntryTypeBadge entryType={row.entry_type} />
    },
    ...(withAccountColumn
      ? [
          {
            key: "account_id",
            header: "账户",
            mono: true,
            render: (row: LedgerRow) => row.account_id ?? "—"
          }
        ]
      : []),
    {
      key: "delta_credits",
      header: "变动",
      align: "right",
      mono: true,
      render: (row) => formatDelta(row.delta_credits)
    },
    {
      key: "balance_after",
      header: "余额",
      align: "right",
      mono: true,
      render: (row) => formatCredits(row.balance_after)
    },
    { key: "reason", header: "原因", render: (row) => row.reason ?? "—" },
    {
      key: "source",
      header: "来源",
      render: (row) => (
        <span>
          {row.source_type}
          {row.source_id ? (
            <>
              {" · "}
              <InlineCode>{row.source_id}</InlineCode>
            </>
          ) : null}
        </span>
      )
    },
    { key: "created_at", header: "时间", render: (row) => formatDateTime(row.created_at) }
  ];

  return (
    <Table
      columns={columns}
      rows={rows}
      rowKey={(row) => row.ledger_entry_id}
      empty={{ message: "还没有额度变动记录。" }}
    />
  );
};

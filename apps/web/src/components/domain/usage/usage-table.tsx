import type { ConsoleUsageRecord } from "../../../api-client/types";
import { formatBytes, formatDateTime } from "../../../lib/format";
import { InlineCode } from "../../ui/key-mask";
import { Table, type Column } from "../../ui/table";
import { UsageStatusBadge } from "../status-badge";
import { inputTypeLabel } from "../job/job-table";

type UsageRow = ConsoleUsageRecord & { account_id?: string; api_key_id?: string };

type UsageTableProps = {
  rows: UsageRow[];
  withAccountColumns?: boolean;
};

export const UsageTable = ({ rows, withAccountColumns = false }: UsageTableProps) => {
  const columns: Column<UsageRow>[] = [
    {
      key: "usage_record_id",
      header: "记录",
      mono: true,
      render: (row) => <InlineCode>{row.usage_record_id.slice(0, 16)}…</InlineCode>
    },
    ...(withAccountColumns
      ? [
          {
            key: "account_id",
            header: "账户",
            mono: true,
            render: (row: UsageRow) => row.account_id ?? "—"
          }
        ]
      : []),
    { key: "operation", header: "操作", render: (row) => row.operation },
    {
      key: "input_type",
      header: "输入类型",
      render: (row) => inputTypeLabel(row.input_type)
    },
    {
      key: "input_bytes",
      header: "输入大小",
      align: "right",
      render: (row) => formatBytes(row.input_bytes)
    },
    {
      key: "status",
      header: "状态",
      render: (row) => <UsageStatusBadge status={row.status} />
    },
    { key: "created_at", header: "记录时间", render: (row) => formatDateTime(row.created_at) }
  ];

  return (
    <Table
      columns={columns}
      rows={rows}
      rowKey={(row) => row.usage_record_id}
      empty={{ message: "还没有用量记录；任务进入终态后会在这里生成事实。" }}
    />
  );
};

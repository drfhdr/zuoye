import Link from "next/link";
import type { ReactNode } from "react";

import type { ConsoleRedactionJobSummary } from "../../../api-client/types";
import { formatBytes, formatDateTime } from "../../../lib/format";
import { INPUT_TYPE_LABELS } from "../../../lib/labels";
import { InlineCode } from "../../ui/key-mask";
import { Table, type Column } from "../../ui/table";
import { JobStatusBadge } from "../status-badge";

type JobRow = ConsoleRedactionJobSummary & { account_id?: string; api_key_id?: string };

type JobTableProps = {
  rows: JobRow[];
  detailBasePath: string;
  withAccountColumns?: boolean;
  toolbar?: ReactNode;
  footer?: ReactNode;
  emptyMessage?: string;
  emptyAction?: ReactNode;
};

export const inputTypeLabel = (inputType: string | null): string =>
  inputType ? (INPUT_TYPE_LABELS[inputType] ?? inputType) : "—";

export const JobTable = ({
  rows,
  detailBasePath,
  withAccountColumns = false,
  toolbar,
  footer,
  emptyMessage = "还没有 Redaction 任务。",
  emptyAction
}: JobTableProps) => {
  const columns: Column<JobRow>[] = [
    {
      key: "job_id",
      header: "任务",
      mono: true,
      render: (row) => (
        <Link href={`${detailBasePath}/${encodeURIComponent(row.job_id)}`}>
          <InlineCode>{row.job_id.slice(0, 19)}…</InlineCode>
        </Link>
      )
    },
    {
      key: "status",
      header: "状态",
      render: (row) => <JobStatusBadge status={row.status} />
    },
    ...(withAccountColumns
      ? [
          {
            key: "account_id",
            header: "账户",
            mono: true,
            render: (row: JobRow) => row.account_id ?? "—"
          }
        ]
      : []),
    {
      key: "input",
      header: "输入",
      render: (row) =>
        `${inputTypeLabel(row.input_type)}${row.input_filename ? ` · ${row.input_filename}` : ""}`
    },
    {
      key: "size",
      header: "大小",
      align: "right",
      render: (row) => formatBytes(row.input_size_bytes)
    },
    {
      key: "redactions",
      header: "脱敏数",
      align: "right",
      render: (row) => (row.redaction_count === null ? "—" : String(row.redaction_count))
    },
    { key: "created_at", header: "创建时间", render: (row) => formatDateTime(row.created_at) }
  ];

  return (
    <Table
      columns={columns}
      rows={rows}
      rowKey={(row) => row.job_id}
      toolbar={toolbar}
      footer={footer}
      empty={{ message: emptyMessage, action: emptyAction }}
    />
  );
};

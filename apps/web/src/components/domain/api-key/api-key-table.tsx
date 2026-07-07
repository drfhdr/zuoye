import type { ReactNode } from "react";

import type { ConsoleApiKey } from "../../../api-client/types";
import { formatDateTime } from "../../../lib/format";
import { KeyMask } from "../../ui/key-mask";
import { Table, type Column } from "../../ui/table";
import { ApiKeyStatusBadge } from "../status-badge";
import { DisableKeyButton } from "./disable-key-button";

type ApiKeyRow = ConsoleApiKey & { account_id?: string };

type ApiKeyTableProps = {
  rows: ApiKeyRow[];
  withAccountColumn?: boolean;
  withDisableAction?: boolean;
  emptyAction?: ReactNode;
};

export const ApiKeyTable = ({
  rows,
  withAccountColumn = false,
  withDisableAction = false,
  emptyAction
}: ApiKeyTableProps) => {
  const columns: Column<ApiKeyRow>[] = [
    { key: "name", header: "名称", render: (row) => row.name },
    ...(withAccountColumn
      ? [
          {
            key: "account_id",
            header: "账户",
            mono: true,
            render: (row: ApiKeyRow) => row.account_id ?? "—"
          }
        ]
      : []),
    {
      key: "key_prefix",
      header: "密钥",
      render: (row) => <KeyMask prefix={row.key_prefix} />
    },
    {
      key: "status",
      header: "状态",
      render: (row) => <ApiKeyStatusBadge status={row.status} />
    },
    { key: "created_at", header: "创建时间", render: (row) => formatDateTime(row.created_at) },
    {
      key: "last_used_at",
      header: "最近使用",
      render: (row) => formatDateTime(row.last_used_at)
    },
    ...(withDisableAction
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (row: ApiKeyRow) =>
              row.status === "active" ? (
                <DisableKeyButton apiKeyId={row.api_key_id} keyName={row.name} />
              ) : null
          }
        ]
      : [])
  ];

  return (
    <Table
      columns={columns}
      rows={rows}
      rowKey={(row) => row.api_key_id}
      size="relaxed"
      empty={{ message: "还没有 API Key。", action: emptyAction }}
    />
  );
};

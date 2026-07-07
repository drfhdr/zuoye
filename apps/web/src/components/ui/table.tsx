import type { ReactNode } from "react";

import { EmptyState } from "./empty-state";
import styles from "./table.module.css";

export type Column<T> = {
  key: string;
  header: string;
  align?: "left" | "right";
  mono?: boolean;
  render: (row: T) => ReactNode;
};

export type TableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: { message: string; action?: ReactNode };
  size?: "dense" | "relaxed";
  toolbar?: ReactNode;
  footer?: ReactNode;
};

export const Table = <T,>({
  columns,
  rows,
  rowKey,
  empty,
  size = "dense",
  toolbar,
  footer
}: TableProps<T>) => (
  <div className={styles.container}>
    {toolbar ? <div className={styles.toolbar}>{toolbar}</div> : null}
    <table className={`${styles.table} ${size === "relaxed" ? styles.relaxed : ""}`}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th
              key={column.key}
              className={column.align === "right" ? styles.alignRight : undefined}
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={columns.length}>
              <EmptyState message={empty.message} action={empty.action} />
            </td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={[
                    column.mono ? "mono" : "",
                    column.align === "right" ? styles.alignRight : ""
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))
        )}
      </tbody>
    </table>
    {footer ? <div className={styles.footer}>{footer}</div> : null}
  </div>
);

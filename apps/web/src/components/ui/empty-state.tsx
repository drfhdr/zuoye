import type { ReactNode } from "react";

import styles from "./empty-state.module.css";

type EmptyStateProps = {
  message: string;
  action?: ReactNode;
};

export const EmptyState = ({ message, action }: EmptyStateProps) => (
  <div className={styles.empty}>
    <p className={styles.message}>{message}</p>
    {action ? <div>{action}</div> : null}
  </div>
);

import type { ReactNode } from "react";

import styles from "./error-notice.module.css";

type ErrorNoticeProps = {
  title: string;
  detail?: string;
  action?: ReactNode;
};

export const ErrorNotice = ({ title, detail, action }: ErrorNoticeProps) => (
  <div className={styles.notice} role="alert">
    <p className={styles.title}>{title}</p>
    {detail ? <p className={styles.detail}>{detail}</p> : null}
    {action ? <div className={styles.action}>{action}</div> : null}
  </div>
);

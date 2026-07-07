import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./page-header.module.css";

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
  backHref?: string;
  backLabel?: string;
};

export const PageHeader = ({
  title,
  description,
  actions,
  backHref,
  backLabel
}: PageHeaderProps) => (
  <header className={styles.header}>
    <div className={styles.copy}>
      {backHref ? (
        <Link className={styles.back} href={backHref}>
          ← {backLabel ?? "返回"}
        </Link>
      ) : null}
      <h2 className={styles.title}>{title}</h2>
      {description ? <p className={styles.description}>{description}</p> : null}
    </div>
    {actions ? <div className={styles.actions}>{actions}</div> : null}
  </header>
);

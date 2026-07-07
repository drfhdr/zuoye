import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./metric-card.module.css";

type MetricCardProps = {
  title: string;
  value: string;
  hint?: string;
  href?: string;
  chart?: ReactNode;
};

export const MetricCard = ({ title, value, hint, href, chart }: MetricCardProps) => {
  const heading = href ? (
    <Link className={styles.titleLink} href={href}>
      {title} →
    </Link>
  ) : (
    <span className={styles.title}>{title}</span>
  );

  return (
    <section className={styles.card}>
      <div className={styles.head}>
        {heading}
        {hint ? <span className={styles.hint}>{hint}</span> : null}
      </div>
      <p className={styles.value}>{value}</p>
      {chart ? <div>{chart}</div> : null}
    </section>
  );
};

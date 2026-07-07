import type { ReactNode } from "react";

import styles from "./card.module.css";

type CardProps = {
  title?: string;
  children: ReactNode;
};

export const Card = ({ title, children }: CardProps) => (
  <section className={styles.card}>
    {title ? <h3 className={styles.title}>{title}</h3> : null}
    {children}
  </section>
);

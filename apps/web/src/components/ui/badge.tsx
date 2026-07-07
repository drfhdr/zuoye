import type { ReactNode } from "react";

import type { BadgeTone } from "../../lib/labels";
import styles from "./badge.module.css";

export const Badge = ({ tone, children }: { tone: BadgeTone; children: ReactNode }) => (
  <span className={`${styles.badge} ${styles[tone]}`}>{children}</span>
);

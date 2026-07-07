import type { ReactNode } from "react";

import styles from "./key-mask.module.css";

export const KeyMask = ({ prefix }: { prefix: string }) => (
  <code className={styles.inline}>{prefix}••••••••</code>
);

export const InlineCode = ({ children }: { children: ReactNode }) => (
  <code className={styles.inline}>{children}</code>
);

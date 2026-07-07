import type { ReactNode } from "react";

import type { NavGroup } from "./navigation";
import { SideNav } from "./side-nav";
import styles from "./app-shell.module.css";

type AppShellProps = {
  title: string;
  contextNote: string;
  navGroups: NavGroup[];
  children: ReactNode;
};

export const AppShell = ({ title, contextNote, navGroups, children }: AppShellProps) => (
  <div className={styles.shell}>
    <aside className={styles.sidebar} aria-label={`${title}导航`}>
      <div className={styles.brand}>
        <span className={styles.brandMark}>M</span>
        <div>
          <p className={styles.brandName}>ModeIO</p>
          <p className={styles.brandArea}>{title}</p>
        </div>
      </div>
      <SideNav groups={navGroups} />
      <p className={styles.contextNote}>{contextNote}</p>
    </aside>
    <main className={styles.main}>{children}</main>
  </div>
);

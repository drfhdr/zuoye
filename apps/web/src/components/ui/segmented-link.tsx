import Link from "next/link";

import styles from "./segmented-link.module.css";

type SegmentedLinkProps = {
  items: Array<{ label: string; href: string; active: boolean }>;
};

export const SegmentedLink = ({ items }: SegmentedLinkProps) => (
  <nav className={styles.group}>
    {items.map((item) => (
      <Link
        key={item.href}
        href={item.href}
        className={`${styles.item} ${item.active ? styles.active : ""}`}
        aria-current={item.active ? "page" : undefined}
      >
        {item.label}
      </Link>
    ))}
  </nav>
);

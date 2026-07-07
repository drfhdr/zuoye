"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { NavGroup } from "./navigation";
import styles from "./side-nav.module.css";

export const SideNav = ({ groups }: { groups: NavGroup[] }) => {
  const pathname = usePathname();

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className={styles.nav}>
      {groups.map((group, index) => (
        <div key={group.title ?? index} className={styles.group}>
          {group.title ? <p className={styles.groupTitle}>{group.title}</p> : null}
          {group.items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.item} ${isActive(item.href, item.exact) ? styles.active : ""}`}
              aria-current={isActive(item.href, item.exact) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
};

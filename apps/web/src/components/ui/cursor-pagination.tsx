import Link from "next/link";

import styles from "./cursor-pagination.module.css";

type CursorPaginationProps = {
  nextHref: string;
};

export const CursorPagination = ({ nextHref }: CursorPaginationProps) => (
  <nav className={styles.nav} aria-label="列表分页">
    <Link className={styles.nextLink} href={nextHref}>
      下一页
    </Link>
  </nav>
);

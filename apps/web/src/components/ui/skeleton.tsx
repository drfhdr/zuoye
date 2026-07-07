import styles from "./skeleton.module.css";

export const Skeleton = ({ variant = "page" }: { variant?: "page" | "table" }) => (
  <div className={styles.stack} aria-hidden="true">
    <div className={styles.title} />
    <div className={styles.line} />
    {variant === "page" ? <div className={styles.block} /> : null}
    <div className={styles.block} />
  </div>
);

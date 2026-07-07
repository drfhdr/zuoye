import type { ComponentPropsWithoutRef } from "react";

import styles from "./input.module.css";

export type InputProps = {
  label: string;
  hint?: string;
  error?: string;
} & ComponentPropsWithoutRef<"input">;

export const Input = ({ label, hint, error, id, className, ...rest }: InputProps) => {
  const inputId = id ?? rest.name ?? label;
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
      <input
        id={inputId}
        {...rest}
        className={[styles.input, error ? styles.hasError : "", className ?? ""]
          .filter(Boolean)
          .join(" ")}
        aria-invalid={error ? true : undefined}
      />
      {error ? <p className={styles.error}>{error}</p> : null}
    </div>
  );
};

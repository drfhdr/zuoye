import type { ComponentPropsWithoutRef } from "react";

import styles from "./button.module.css";

export type ButtonProps = {
  variant?: "primary" | "cta" | "secondary" | "danger";
  loading?: boolean;
  loadingText?: string;
  fullWidth?: boolean;
} & ComponentPropsWithoutRef<"button">;

export const Button = ({
  variant = "secondary",
  loading = false,
  loadingText = "处理中…",
  fullWidth = false,
  disabled,
  children,
  className,
  ...rest
}: ButtonProps) => (
  <button
    type="button"
    {...rest}
    disabled={disabled || loading}
    className={[
      styles.button,
      styles[variant],
      fullWidth ? styles.fullWidth : "",
      className ?? ""
    ]
      .filter(Boolean)
      .join(" ")}
  >
    {loading ? loadingText : children}
  </button>
);

"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./copy-button.module.css";

type CopyButtonProps = {
  text: string;
  label?: string;
  tone?: "light" | "dark";
};

export const CopyButton = ({ text, label = "复制", tone = "light" }: CopyButtonProps) => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    []
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timer.current) {
        clearTimeout(timer.current);
      }
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard 不可用（非安全上下文）时静默；用户仍可手动选择文本。
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className={`${styles.button} ${tone === "dark" ? styles.dark : ""}`}
    >
      {copied ? "已复制" : label}
    </button>
  );
};

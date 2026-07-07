"use client";

import styles from "./tabs.module.css";

type TabsProps = {
  items: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  variant?: "underline" | "pill";
};

export const Tabs = ({ items, value, onChange, variant = "underline" }: TabsProps) => (
  <div
    role="tablist"
    className={variant === "underline" ? styles.underlineList : styles.pillList}
  >
    {items.map((item) => {
      const active = item.value === value;
      return (
        <button
          key={item.value}
          role="tab"
          type="button"
          aria-selected={active}
          className={[
            variant === "underline" ? styles.underlineTab : styles.pillTab,
            active ? styles.active : ""
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      );
    })}
  </div>
);

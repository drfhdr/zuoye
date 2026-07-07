"use client";

import { useState } from "react";

import type { CodeLanguage } from "../../../lib/highlight";
import { CodeBlock } from "../../ui/code-block";
import { Tabs } from "../../ui/tabs";
import styles from "./multi-lang-code.module.css";

export type CodeSample = {
  label: string;
  language: CodeLanguage;
  code: string;
  installHint?: string;
};

const getInitialActive = (samples: CodeSample[], initialActive?: string) =>
  samples.some((sample) => sample.label === initialActive)
    ? initialActive
    : samples[0]?.label ?? "";

export const MultiLangCode = ({
  samples,
  initialActive
}: {
  samples: CodeSample[];
  initialActive?: string;
}) => {
  const [active, setActive] = useState(() => getInitialActive(samples, initialActive));
  const current = samples.find((sample) => sample.label === active) ?? samples[0];

  if (!current) {
    return null;
  }

  return (
    <div className={styles.stack}>
      <Tabs
        variant="pill"
        items={samples.map((sample) => ({ value: sample.label, label: sample.label }))}
        value={current.label}
        onChange={setActive}
      />
      {current.installHint ? <p className={styles.install}>{current.installHint}</p> : null}
      <CodeBlock code={current.code} language={current.language} title={current.label} />
    </div>
  );
};

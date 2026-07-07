import { highlightLine, type CodeLanguage } from "../../lib/highlight";
import { CopyButton } from "./copy-button";
import styles from "./code-block.module.css";

type CodeBlockProps = {
  code: string;
  language?: CodeLanguage;
  title?: string;
  copyText?: string;
};

export const CodeBlock = ({ code, language = "bash", title, copyText }: CodeBlockProps) => (
  <div className={styles.panel}>
    <div className={styles.head}>
      <span className={styles.title}>{title ?? language}</span>
      <CopyButton text={copyText ?? code} tone="dark" />
    </div>
    <pre className={styles.pre}>
      <code>
        {code.split("\n").map((line, index) => (
          <span key={index} className={styles.line}>
            {highlightLine(line, language, String(index))}
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  </div>
);

import type { ConsoleRedactionJobDetail } from "../../../api-client/types";
import { formatBytes, formatDateTime } from "../../../lib/format";
import { Card } from "../../ui/card";
import styles from "./download-card.module.css";

export const DownloadCard = ({ job }: { job: ConsoleRedactionJobDetail }) => {
  if (job.status === "expired") {
    return (
      <Card title="输出">
        <p className={styles.muted}>输出已过期删除；如需结果请重新提交任务。</p>
      </Card>
    );
  }

  if (!job.output_file) {
    return null;
  }

  const output = job.output_file;
  return (
    <Card title="输出">
      <dl className={styles.rows}>
        <div className={styles.row}>
          <dt className={styles.label}>文件</dt>
          <dd>{output.filename}</dd>
        </div>
        <div className={styles.row}>
          <dt className={styles.label}>大小</dt>
          <dd>{formatBytes(output.size_bytes)}</dd>
        </div>
        <div className={styles.row}>
          <dt className={styles.label}>有效期至</dt>
          <dd>{formatDateTime(output.expires_at)}</dd>
        </div>
      </dl>
      {/* 签名 URL 指向 apps/api，跨端口顶级导航：用原生 <a>，不用 next/link。 */}
      <a className={styles.download} href={output.download_url} target="_blank" rel="noopener">
        下载脱敏结果
      </a>
    </Card>
  );
};

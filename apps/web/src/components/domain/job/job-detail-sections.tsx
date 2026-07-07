import type { ConsoleRedactionJobDetail } from "../../../api-client/types";
import { formatBytes, formatDateTime } from "../../../lib/format";
import { Badge } from "../../ui/badge";
import { Card } from "../../ui/card";
import { InlineCode } from "../../ui/key-mask";
import { JobStatusBadge } from "../status-badge";
import { inputTypeLabel } from "./job-table";
import styles from "./job-detail-sections.module.css";

type JobDetail = ConsoleRedactionJobDetail & { account_id?: string; api_key_id?: string };

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className={styles.field}>
    <dt className={styles.fieldLabel}>{label}</dt>
    <dd className={styles.fieldValue}>{children}</dd>
  </div>
);

export const JobDetailSections = ({ job }: { job: JobDetail }) => (
  <div className={styles.grid}>
    <Card title="任务信息">
      <dl className={styles.fields}>
        <Field label="状态">
          <JobStatusBadge status={job.status} />
        </Field>
        <Field label="任务 ID">
          <InlineCode>{job.job_id}</InlineCode>
        </Field>
        <Field label="请求 ID">
          <InlineCode>{job.request_id}</InlineCode>
        </Field>
        {job.account_id ? (
          <Field label="账户">
            <InlineCode>{job.account_id}</InlineCode>
          </Field>
        ) : null}
        {job.api_key_id ? (
          <Field label="API Key">
            <InlineCode>{job.api_key_id}</InlineCode>
          </Field>
        ) : null}
        <Field label="创建时间">{formatDateTime(job.created_at)}</Field>
        <Field label="完成时间">{formatDateTime(job.completed_at)}</Field>
      </dl>
    </Card>

    <Card title="输入">
      <dl className={styles.fields}>
        <Field label="来源">{job.input_source === "file" ? "文件上传" : "文本"}</Field>
        <Field label="类型">{inputTypeLabel(job.input_type)}</Field>
        <Field label="文件名">{job.input_filename ?? "—"}</Field>
        <Field label="大小">{formatBytes(job.input_size_bytes)}</Field>
      </dl>
    </Card>

    <Card title="脱敏结果">
      <dl className={styles.fields}>
        <Field label="脱敏方式">{job.redaction_style}</Field>
        <Field label="脱敏数量">
          {job.redaction_count === null ? "—" : String(job.redaction_count)}
        </Field>
        <Field label="命中类别">
          {job.detected_categories.length > 0 ? (
            <span className={styles.categories}>
              {job.detected_categories.map((category) => (
                <Badge key={category} tone="neutral">
                  {category}
                </Badge>
              ))}
            </span>
          ) : (
            "—"
          )}
        </Field>
      </dl>
    </Card>

    {job.warnings.length > 0 ? (
      <Card title="警告">
        <ul className={styles.warningList}>
          {job.warnings.map((warning) => (
            <li key={`${warning.code}-${warning.message}`} className={styles.warning}>
              <Badge tone="warning">{warning.code}</Badge>
              <span>{warning.message}</span>
            </li>
          ))}
        </ul>
      </Card>
    ) : null}

    {job.error ? (
      <Card title="错误">
        <dl className={styles.fields}>
          <Field label="错误码">
            <InlineCode>{job.error.code}</InlineCode>
          </Field>
          <Field label="说明">{job.error.detail}</Field>
          <Field label="可重试">{job.error.retryable ? "是" : "否"}</Field>
        </dl>
      </Card>
    ) : null}
  </div>
);

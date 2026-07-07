import { getConsoleDifyRedactIntegration } from "@/src/api-client/console";
import {
  MultiLangCode,
  type CodeSample
} from "@/src/components/domain/integration/multi-lang-code";
import { Card } from "@/src/components/ui/card";
import { InlineCode } from "@/src/components/ui/key-mask";
import { PageHeader } from "@/src/components/ui/page-header";

import styles from "./page.module.css";

export const dynamic = "force-dynamic";

const MASKED_KEY = "mk_live_****";

const buildSamples = (apiBaseUrl: string): CodeSample[] => [
  {
    label: "curl",
    language: "bash",
    code: `# 创建 Redaction 任务（文本输入；Idempotency-Key 必填）
curl -X POST "${apiBaseUrl}/v1/redactions" \\
  -H "Authorization: Bearer ${MASKED_KEY}" \\
  -H "Idempotency-Key: your-unique-key-001" \\
  -H "Content-Type: application/json" \\
  -d '{"input": {"kind": "text", "text": "联系 alice@example.com"}}'

# 轮询任务状态，完成后按响应里的下载地址取结果
sleep 2
curl "${apiBaseUrl}/v1/redactions/{job_id}" \\
  -H "Authorization: Bearer ${MASKED_KEY}"`
  },
  {
    label: "Python",
    language: "python",
    installHint: "pip install requests",
    code: `import requests

BASE_URL = "${apiBaseUrl}"
HEADERS = {"Authorization": "Bearer ${MASKED_KEY}"}

# 创建任务（幂等键必填，重放同一键返回同一任务）
created = requests.post(
    f"{BASE_URL}/v1/redactions",
    headers={**HEADERS, "Idempotency-Key": "your-unique-key-001"},
    json={"input": {"kind": "text", "text": "联系 alice@example.com"}},
    timeout=30,
).json()

# 轮询直至终态，然后下载输出
job = requests.get(
    f"{BASE_URL}/v1/redactions/{created['job_id']}",
    headers=HEADERS,
    timeout=30,
).json()
print(job["status"], job.get("output_file"))`
  },
  {
    label: "JavaScript",
    language: "javascript",
    code: `const BASE_URL = "${apiBaseUrl}";
const HEADERS = { Authorization: "Bearer ${MASKED_KEY}" };
const timeoutMs = 30000;

// 创建任务（Idempotency-Key 必填）
const created = await fetch(\`\${BASE_URL}/v1/redactions\`, {
  method: "POST",
  headers: {
    ...HEADERS,
    "Idempotency-Key": "your-unique-key-001",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ input: { kind: "text", text: "联系 alice@example.com" } }),
  signal: AbortSignal.timeout(timeoutMs),
}).then((res) => res.json());

// 轮询直至终态
const job = await fetch(\`\${BASE_URL}/v1/redactions/\${created.job_id}\`, {
  headers: HEADERS,
  signal: AbortSignal.timeout(timeoutMs),
}).then((res) => res.json());
console.log(job.status, job.output_file);`
  }
];

export default async function ConsoleDifyRedactPage({
  searchParams
}: {
  searchParams: Promise<{ sample?: string }>;
}) {
  const { sample: initialSample } = await searchParams;
  const integration = await getConsoleDifyRedactIntegration();

  return (
    <div className="page-stack">
      <PageHeader
        title="接入引导"
        description="直接调用 Redaction API，或在 Dify 中使用 ModeIO Redact 插件。示例中的密钥占位请替换为你的 API Key。"
      />

      <MultiLangCode
        samples={buildSamples(integration.api_base_url)}
        initialActive={initialSample}
      />

      <Card title="Dify 插件">
        <dl className={styles.rows}>
          <div className={styles.row}>
            <dt className={styles.label}>Provider</dt>
            <dd>{integration.provider_display_name}</dd>
          </div>
          <div className={styles.row}>
            <dt className={styles.label}>插件命名空间</dt>
            <dd>
              <InlineCode>{integration.plugin_namespace}</InlineCode>
            </dd>
          </div>
          <div className={styles.row}>
            <dt className={styles.label}>工具</dt>
            <dd className={styles.tools}>
              {integration.tools.map((tool) => (
                <InlineCode key={tool}>{tool}</InlineCode>
              ))}
            </dd>
          </div>
          <div className={styles.row}>
            <dt className={styles.label}>API 地址</dt>
            <dd>
              <InlineCode>{integration.api_base_url}</InlineCode>
            </dd>
          </div>
          <div className={styles.row}>
            <dt className={styles.label}>凭证说明</dt>
            <dd>{integration.api_key_help}</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}

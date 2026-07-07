import type { RedactionStatus } from "../api-client/types";

export type BadgeTone = "success" | "warning" | "danger" | "neutral";

export const REDACTION_STATUS_LABELS: Record<
  RedactionStatus,
  { label: string; tone: BadgeTone }
> = {
  queued: { label: "排队中", tone: "warning" },
  processing: { label: "处理中", tone: "warning" },
  completed: { label: "已完成", tone: "success" },
  failed: { label: "失败", tone: "danger" },
  unsupported: { label: "不支持", tone: "danger" },
  expired: { label: "已过期", tone: "neutral" }
};

export const API_KEY_STATUS_LABELS: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "启用", tone: "success" },
  disabled: { label: "已停用", tone: "neutral" }
};

export const ACCOUNT_STATUS_LABELS: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "正常", tone: "success" },
  suspended: { label: "已暂停", tone: "danger" }
};

export const LEDGER_ENTRY_TYPE_LABELS: Record<string, { label: string; tone: BadgeTone }> = {
  purchase: { label: "购买", tone: "success" },
  manual_grant: { label: "手动发放", tone: "success" },
  usage_charge: { label: "用量扣费", tone: "warning" },
  refund: { label: "退款", tone: "neutral" },
  adjustment: { label: "调整", tone: "neutral" }
};

export const USAGE_STATUS_LABELS: Record<string, { label: string; tone: BadgeTone }> = {
  completed: { label: "已完成", tone: "success" },
  failed: { label: "失败", tone: "danger" },
  unsupported: { label: "不支持", tone: "danger" },
  expired: { label: "已过期", tone: "neutral" }
};

export const INPUT_TYPE_LABELS: Record<string, string> = {
  text: "文本",
  markdown: "Markdown",
  docx: "DOCX",
  pdf: "PDF",
  pptx: "PPTX"
};

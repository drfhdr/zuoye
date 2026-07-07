// 全部格式化只在 server 组件调用，时区固定，避免 hydration 文案漂移。

const dateTimeFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit"
});

export const formatDateTime = (iso: string | null): string =>
  iso ? dateTimeFormatter.format(new Date(iso)) : "—";

export const formatBytes = (bytes: number | null): string => {
  if (bytes === null) {
    return "—";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const formatCredits = (credits: number): string =>
  new Intl.NumberFormat("zh-CN").format(credits);

export const formatDelta = (credits: number): string =>
  credits > 0 ? `+${formatCredits(credits)}` : formatCredits(credits);

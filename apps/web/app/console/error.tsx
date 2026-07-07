"use client";

import { Button } from "@/src/components/ui/button";
import { ErrorNotice } from "@/src/components/ui/error-notice";

// 生产环境 error.message 已被 Next 脱敏，只展示通用文案。
export default function ConsoleError({ reset }: { error: Error; reset: () => void }) {
  return (
    <ErrorNotice
      title="数据加载失败"
      detail="请确认本地 API（./scripts/dev）正在运行，然后重试。"
      action={<Button onClick={reset}>重试</Button>}
    />
  );
}

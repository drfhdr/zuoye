import type { Metadata } from "next";
import type { ReactNode } from "react";

import { ToastProvider } from "@/src/components/ui/toast";

import "./globals.css";

export const metadata: Metadata = {
  title: "ModeIO 控制台",
  description: "ModeIO 客户控制台与内部管理后台。"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}

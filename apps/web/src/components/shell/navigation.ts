export type NavItem = {
  href: string;
  label: string;
  exact?: boolean;
};

export type NavGroup = {
  title: string | null;
  items: NavItem[];
};

export const consoleNavGroups: NavGroup[] = [
  {
    title: null,
    items: [{ href: "/console", label: "概览", exact: true }]
  },
  {
    title: "Redaction",
    items: [{ href: "/console/redaction-jobs", label: "任务" }]
  },
  {
    title: "管理",
    items: [
      { href: "/console/api-keys", label: "API Keys" },
      { href: "/console/usage", label: "用量" },
      { href: "/console/ledger", label: "额度账本" }
    ]
  },
  {
    title: "接入",
    items: [{ href: "/console/integrations/dify-redact", label: "接入引导" }]
  }
];

export const adminNavGroups: NavGroup[] = [
  {
    title: null,
    items: [{ href: "/admin", label: "概览", exact: true }]
  },
  {
    title: "运营",
    items: [
      { href: "/admin/accounts", label: "账户" },
      { href: "/admin/api-keys", label: "API Keys" },
      { href: "/admin/redaction-jobs", label: "任务" }
    ]
  },
  {
    title: "计费事实",
    items: [
      { href: "/admin/usage", label: "用量" },
      { href: "/admin/ledger", label: "额度账本" }
    ]
  }
];

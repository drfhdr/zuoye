import type { ApiConfig } from "../config.js";
import { isLocalPublicApiHost } from "./local-host.js";

export type SessionAuthContext = {
  accountId: string;
  tenantId: string;
  userId: string;
  staffRole: boolean;
};

export const DEV_SESSION: SessionAuthContext = {
  accountId: "acct_dev",
  tenantId: "tnt_dev",
  userId: "usr_dev",
  staffRole: false
};

export const isDevSessionEnabled = (config: ApiConfig): boolean => {
  if (config.appEnv === "live") {
    return false;
  }

  return isLocalPublicApiHost(config.apiPublicBaseUrl);
};

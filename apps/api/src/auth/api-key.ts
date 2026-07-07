import { and, eq } from "drizzle-orm";

import type { createDatabase } from "../db/client.js";
import { accounts, apiKeys, tenants } from "../db/schema.js";
import { hashSha256 } from "../ids.js";

type Database = ReturnType<typeof createDatabase>;

export type ApiKeyAuthContext = {
  accountId: string;
  tenantId: string;
  apiKeyId: string;
};

const LAST_USED_UPDATE_INTERVAL_MS = 60 * 1000;
const lastUsedUpdateAtByApiKey = new Map<string, number>();

export const hashApiKey = (apiKey: string): string => hashSha256(apiKey);

const scheduleLastUsedAtUpdate = (database: Database, apiKeyId: string) => {
  const now = Date.now();
  const lastUpdateAt = lastUsedUpdateAtByApiKey.get(apiKeyId) ?? 0;
  if (now - lastUpdateAt < LAST_USED_UPDATE_INTERVAL_MS) {
    return;
  }

  lastUsedUpdateAtByApiKey.set(apiKeyId, now);
  void database.db
    .update(apiKeys)
    .set({ lastUsedAt: new Date(now) })
    .where(eq(apiKeys.apiKeyId, apiKeyId))
    .catch(() => {
      lastUsedUpdateAtByApiKey.delete(apiKeyId);
    });
};

export const authenticateApiKey = async (
  database: Database,
  authorization: string | undefined
): Promise<ApiKeyAuthContext | null> => {
  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  const apiKey = authorization.slice("Bearer ".length).trim();
  if (!apiKey) {
    return null;
  }

  const rows = await database.db
    .select({
      accountId: apiKeys.accountId,
      tenantId: apiKeys.tenantId,
      apiKeyId: apiKeys.apiKeyId
    })
    .from(apiKeys)
    .innerJoin(accounts, eq(accounts.accountId, apiKeys.accountId))
    .innerJoin(tenants, eq(tenants.tenantId, apiKeys.tenantId))
    .where(
      and(
        eq(apiKeys.keyHash, hashApiKey(apiKey)),
        eq(apiKeys.status, "active"),
        eq(accounts.status, "active"),
        eq(tenants.status, "active")
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row) {
    return null;
  }

  scheduleLastUsedAtUpdate(database, row.apiKeyId);

  return {
    accountId: row.accountId,
    tenantId: row.tenantId,
    apiKeyId: row.apiKeyId
  };
};

export const buildApiKeySecret = (appEnv: string, publicId: string, secret: string) =>
  `mk_${appEnv}_${publicId}_${secret}`;

export const apiKeyPrefix = (apiKey: string): string =>
  apiKey.split("_").slice(0, 3).join("_");

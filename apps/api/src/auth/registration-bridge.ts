import { eq } from "drizzle-orm";

import type { createDatabase } from "../db/client.js";
import { accounts, authUsers, tenants } from "../db/schema.js";
import { makeId } from "../ids.js";

type Database = ReturnType<typeof createDatabase>;

export type AuthUserForAccount = {
  id: string;
};

export const createAccountForAuthUser = async (
  database: Database,
  user: AuthUserForAccount
) => {
  const tenantId = makeId("tnt");
  const accountId = makeId("acct");

  await database.db.transaction(async (tx) => {
    await tx.insert(tenants).values({
      tenantId,
      status: "active"
    });

    await tx.insert(accounts).values({
      accountId,
      tenantId,
      ownerUserId: user.id,
      creditBalance: 0,
      status: "active"
    });
  });

  return {
    accountId,
    tenantId,
    userId: user.id
  };
};

export const deleteAuthUser = async (database: Database, userId: string) => {
  await database.db.delete(authUsers).where(eq(authUsers.id, userId));
};

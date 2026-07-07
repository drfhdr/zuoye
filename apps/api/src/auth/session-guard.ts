import { eq } from "drizzle-orm";
import type { Context } from "hono";

import type { ApiConfig } from "../config.js";
import type { createDatabase } from "../db/client.js";
import { accounts, authUsers } from "../db/schema.js";
import { problem, problemResponse } from "../problem.js";
import { DEV_SESSION, isDevSessionEnabled, type SessionAuthContext } from "./dev-session.js";

type Database = ReturnType<typeof createDatabase>;

export type AuthSessionResult = {
  session: {
    id: string;
    userId: string;
  };
  user: {
    id: string;
    email: string;
    staff?: boolean;
  };
} | null;

export type GetAuthSession = (headers: Headers) => Promise<AuthSessionResult>;

export type ResolveAccountForUser = (
  userId: string
) => Promise<SessionAuthContext | null>;

export type SessionGuard = {
  requireConsoleSession: (
    c: Context,
    requestId: string
  ) => Promise<SessionAuthContext | Response>;
  requireAdminSession: (
    c: Context,
    requestId: string
  ) => Promise<SessionAuthContext | Response>;
};

export const createDrizzleSessionAccountResolver =
  (database: Database): ResolveAccountForUser =>
  async (userId: string) => {
    const rows = await database.db
      .select({
        accountId: accounts.accountId,
        tenantId: accounts.tenantId,
        userId: authUsers.id,
        staffRole: authUsers.staff
      })
      .from(accounts)
      .innerJoin(authUsers, eq(accounts.ownerUserId, authUsers.id))
      .where(eq(accounts.ownerUserId, userId))
      .limit(1);

    return rows[0] ?? null;
  };

const unauthenticatedResponse = (c: Context, requestId: string) =>
  problemResponse(
    c,
    problem(
      requestId,
      401,
      "UNAUTHENTICATED",
      "Unauthenticated",
      "Console session is required."
    ),
    401
  );

const forbiddenResponse = (c: Context, requestId: string) =>
  problemResponse(
    c,
    problem(
      requestId,
      403,
      "FORBIDDEN",
      "Forbidden",
      "Admin access required."
    ),
    403
  );

const accountNotLinkedResponse = (c: Context, requestId: string) =>
  problemResponse(
    c,
    problem(
      requestId,
      403,
      "ACCOUNT_NOT_LINKED",
      "Account not linked",
      "Authenticated user does not have a ModeIO account."
    ),
    403
  );

const isDevSession = (session: SessionAuthContext): boolean =>
  session.accountId === DEV_SESSION.accountId &&
  session.tenantId === DEV_SESSION.tenantId &&
  session.userId === DEV_SESSION.userId;

export const createSessionGuard = ({
  config,
  getSession,
  resolveAccountForUser
}: {
  config: ApiConfig;
  getSession: GetAuthSession;
  resolveAccountForUser: ResolveAccountForUser;
}): SessionGuard => {
  const requireConsoleSession = async (
    c: Context,
    requestId: string
  ): Promise<SessionAuthContext | Response> => {
    const authSession = await getSession(c.req.raw.headers);
    if (authSession) {
      const account = await resolveAccountForUser(authSession.user.id);
      return account ?? accountNotLinkedResponse(c, requestId);
    }

    if (isDevSessionEnabled(config)) {
      return DEV_SESSION;
    }

    return unauthenticatedResponse(c, requestId);
  };

  return {
    requireConsoleSession,
    requireAdminSession: async (c: Context, requestId: string) => {
      const session = await requireConsoleSession(c, requestId);
      if (session instanceof Response) {
        return session;
      }

      if (isDevSession(session) && c.req.header("X-ModeIO-Dev-Staff") === "true") {
        return {
          ...session,
          staffRole: true
        };
      }

      if (!session.staffRole) {
        return forbiddenResponse(c, requestId);
      }

      return session;
    }
  };
};

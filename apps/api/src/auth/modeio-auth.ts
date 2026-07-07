import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";

import type { ApiConfig } from "../config.js";
import type { createDatabase } from "../db/client.js";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications
} from "../db/schema.js";
import { isLocalPublicApiHost } from "./local-host.js";
import { createAccountForAuthUser, deleteAuthUser } from "./registration-bridge.js";

type Database = ReturnType<typeof createDatabase>;

const originFor = (value: string): string | null => {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

const localWebOrigins = (config: ApiConfig): string[] => {
  if (!isLocalPublicApiHost(config.apiPublicBaseUrl)) {
    return [];
  }

  return [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "http://localhost:3003"
  ];
};

export const authTrustedOrigins = (config: ApiConfig): string[] =>
  Array.from(
    new Set(
      [
        originFor(config.betterAuthUrl),
        originFor(config.apiPublicBaseUrl),
        ...config.betterAuthTrustedOrigins.map(originFor),
        ...localWebOrigins(config)
      ].filter((origin): origin is string => origin !== null)
    )
  );

export const createModeioAuth = (config: ApiConfig, database: Database) =>
  betterAuth({
    appName: "ModeIO",
    baseURL: config.betterAuthUrl,
    basePath: "/auth",
    secret: config.betterAuthSecret,
    trustedOrigins: authTrustedOrigins(config),
    database: drizzleAdapter(database.db, {
      provider: "pg",
      schema: {
        authUser: authUsers,
        authSession: authSessions,
        authAccount: authAccounts,
        authVerification: authVerifications
      },
      transaction: true
    }),
    emailAndPassword: {
      enabled: true
    },
    user: {
      modelName: "authUser",
      additionalFields: {
        staff: {
          type: "boolean",
          required: true,
          input: false,
          defaultValue: false
        }
      }
    },
    session: {
      modelName: "authSession"
    },
    account: {
      modelName: "authAccount"
    },
    verification: {
      modelName: "authVerification"
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            try {
              await createAccountForAuthUser(database, user);
            } catch {
              await deleteAuthUser(database, user.id);
              throw new APIError("INTERNAL_SERVER_ERROR", {
                code: "ACCOUNT_CREATION_FAILED",
                message: "Failed to create ModeIO account for user."
              });
            }
          }
        }
      }
    }
  });

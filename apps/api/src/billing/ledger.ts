import { and, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import {
  accounts,
  creditLedgerEntries,
  type CreditLedgerEntryRow,
  type LedgerEntryType
} from "../db/schema.js";
import * as schema from "../db/schema.js";
import { makeId } from "../ids.js";

type Db = PostgresJsDatabase<typeof schema>;

export type CreateLedgerEntryInput = {
  accountId: string;
  tenantId: string;
  entryType: LedgerEntryType;
  deltaCredits: number;
  sourceType: string;
  sourceId?: string | null;
  idempotencyKey: string;
  requestId?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
};

export type CreateLedgerEntryResult = {
  entry: CreditLedgerEntryRow;
  created: boolean;
};

const isUniqueConstraintError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  (error as { code?: unknown }).code === "23505";

const findByIdempotencyKey = async (
  db: Db,
  input: CreateLedgerEntryInput
): Promise<CreditLedgerEntryRow | null> => {
  const [existing] = await db
    .select()
    .from(creditLedgerEntries)
    .where(eq(creditLedgerEntries.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (!existing) {
    return null;
  }

  if (existing.accountId !== input.accountId) {
    throw new Error(
      `Ledger idempotency key ${input.idempotencyKey} belongs to another account.`
    );
  }

  return existing;
};

export const createLedgerEntry = async (
  db: Db,
  input: CreateLedgerEntryInput
): Promise<CreateLedgerEntryResult> => {
  if (!Number.isInteger(input.deltaCredits) || input.deltaCredits === 0) {
    throw new Error("Ledger delta_credits must be a non-zero integer.");
  }
  if (!input.idempotencyKey.trim()) {
    throw new Error("Ledger idempotency_key must not be blank.");
  }

  const existing = await findByIdempotencyKey(db, input);
  if (existing) {
    return { entry: existing, created: false };
  }

  try {
    const entry = await db.transaction(async (tx) => {
      const [account] = await tx
        .update(accounts)
        .set({
          creditBalance: sql`${accounts.creditBalance} + ${input.deltaCredits}`
        })
        .where(
          and(
            eq(accounts.accountId, input.accountId),
            eq(accounts.tenantId, input.tenantId)
          )
        )
        .returning({ creditBalance: accounts.creditBalance });

      if (!account) {
        throw new Error(`Account ${input.accountId} not found for ledger entry.`);
      }

      const [inserted] = await tx
        .insert(creditLedgerEntries)
        .values({
          ledgerEntryId: makeId("ledger"),
          accountId: input.accountId,
          tenantId: input.tenantId,
          entryType: input.entryType,
          deltaCredits: input.deltaCredits,
          balanceAfter: account.creditBalance,
          sourceType: input.sourceType,
          sourceId: input.sourceId ?? null,
          idempotencyKey: input.idempotencyKey,
          requestId: input.requestId ?? null,
          reason: input.reason ?? null,
          metadata: input.metadata ?? null
        })
        .onConflictDoNothing({ target: creditLedgerEntries.idempotencyKey })
        .returning();

      if (!inserted) {
        throw new Error(
          `Ledger idempotency race on key ${input.idempotencyKey}; rolling back balance update.`
        );
      }

      return inserted;
    });

    return { entry, created: true };
  } catch (error) {
    // 唯一冲突或事务内竞态：并发同键已入账，重查后按幂等命中返回。
    const replay = await findByIdempotencyKey(db, input);
    if (replay) {
      return { entry: replay, created: false };
    }
    if (isUniqueConstraintError(error)) {
      throw new Error(
        `Ledger idempotency conflict on ${input.idempotencyKey} without a readable entry.`
      );
    }
    throw error;
  }
};

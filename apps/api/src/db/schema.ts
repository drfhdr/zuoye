import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";

export const app = pgSchema("app");

export const authUsers = app.table(
  "auth_user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    staff: boolean("staff").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [uniqueIndex("auth_user_email_unique_idx").on(table.email)]
);

export const authSessions = app.table(
  "auth_session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" })
  },
  (table) => [
    uniqueIndex("auth_session_token_unique_idx").on(table.token),
    index("auth_session_user_idx").on(table.userId)
  ]
);

export const authAccounts = app.table(
  "auth_account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    index("auth_account_user_idx").on(table.userId),
    uniqueIndex("auth_account_provider_account_unique_idx").on(
      table.providerId,
      table.accountId
    )
  ]
);

export const authVerifications = app.table("auth_verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const tenants = app.table("tenant", {
  tenantId: text("tenant_id").primaryKey(),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const accounts = app.table(
  "account",
  {
    accountId: text("account_id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.tenantId),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => authUsers.id),
    creditBalance: bigint("credit_balance", { mode: "number" }).notNull().default(0),
    status: text("status").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    uniqueIndex("account_owner_user_unique_idx").on(table.ownerUserId),
    uniqueIndex("account_tenant_unique_idx").on(table.tenantId)
  ]
);

export const apiKeys = app.table("api_key", {
  apiKeyId: text("api_key_id").primaryKey(),
  accountId: text("account_id")
    .notNull()
    .references(() => accounts.accountId),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.tenantId),
  name: text("name").notNull(),
  keyPrefix: text("key_prefix").notNull(),
  keyHash: text("key_hash").notNull(),
  status: text("status").notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export type RedactionStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "unsupported"
  | "expired";

export type RedactionInputSource = "text" | "file";

export type RedactionInputType = "text" | "markdown" | "docx" | "pdf" | "pptx";

export type BuiltInRedactionCategory =
  | "email"
  | "phone"
  | "id_number"
  | "bank_card"
  | "person_name"
  | "address"
  | "org";

export type RedactionPolicy = {
  enabled_categories?: BuiltInRedactionCategory[];
  custom_terms?: string[];
};

export type EffectiveRedactionPolicy = {
  source: "request" | "modeio_default";
  version: "request-v1" | "modeio-default-pii-v1";
  enabled_categories: BuiltInRedactionCategory[];
  custom_terms: string[];
};

export type RedactionRequestMetadata = {
  external_id?: string;
  source?: string;
};

export type Problem = {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  request_id: string;
  retryable: boolean;
  details?: Array<{
    field: string;
    code: string;
    message: string;
  }>;
};

export type RedactionWarning = {
  code: string;
  message: string;
  severity: string;
};

export type UsageProduct = "redact";

export type LedgerEntryType =
  | "purchase"
  | "manual_grant"
  | "usage_charge"
  | "refund"
  | "adjustment";

export const redactionJobs = app.table("redaction_job", {
  jobId: text("job_id").primaryKey(),
  requestId: text("request_id").notNull(),
  accountId: text("account_id")
    .notNull()
    .references(() => accounts.accountId),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.tenantId),
  apiKeyId: text("api_key_id")
    .notNull()
    .references(() => apiKeys.apiKeyId),
  status: text("status").notNull().$type<RedactionStatus>(),
  inputSource: text("input_source").notNull().$type<RedactionInputSource>(),
  inputTypeHint: text("input_type_hint"),
  inputType: text("input_type").$type<RedactionInputType | null>(),
  inputObjectKey: text("input_object_key").notNull(),
  inputFilename: text("input_filename"),
  inputSizeBytes: integer("input_size_bytes").notNull(),
  effectivePolicyJson: jsonb("effective_policy_json")
    .notNull()
    .$type<EffectiveRedactionPolicy>(),
  requestMetadataJson: jsonb("request_metadata_json").$type<RedactionRequestMetadata | null>(),
  redactionStyle: text("redaction_style").notNull(),
  attemptCount: integer("attempt_count").notNull().default(0),
  lockedBy: text("locked_by"),
  lockExpiresAt: timestamp("lock_expires_at", { withTimezone: true }),
  outputObjectKey: text("output_object_key"),
  outputFilename: text("output_filename"),
  outputMimeType: text("output_mime_type"),
  outputSizeBytes: integer("output_size_bytes"),
  outputExpiresAt: timestamp("output_expires_at", { withTimezone: true }),
  detectedCategories: jsonb("detected_categories").notNull().$type<string[]>(),
  redactionCount: integer("redaction_count"),
  warningsJson: jsonb("warnings_json").notNull().$type<RedactionWarning[]>(),
  errorJson: jsonb("error_json").$type<Problem | null>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  settledAt: timestamp("settled_at", { withTimezone: true })
});

export type RedactionJobRow = typeof redactionJobs.$inferSelect;

export const redactionCreateIdempotency = app.table("redaction_create_idempotency", {
  idempotencyRecordId: text("idempotency_record_id").primaryKey(),
  accountId: text("account_id")
    .notNull()
    .references(() => accounts.accountId),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.tenantId),
  apiKeyId: text("api_key_id")
    .notNull()
    .references(() => apiKeys.apiKeyId),
  idempotencyKey: text("idempotency_key").notNull(),
  method: text("method").notNull(),
  path: text("path").notNull(),
  requestFingerprint: text("request_fingerprint").notNull(),
  jobId: text("job_id")
    .notNull()
    .references(() => redactionJobs.jobId),
  responseStatus: integer("response_status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull()
});

export const usageRecords = app.table("usage_record", {
  usageRecordId: text("usage_record_id").primaryKey(),
  requestId: text("request_id").notNull(),
  jobId: text("job_id"),
  accountId: text("account_id")
    .notNull()
    .references(() => accounts.accountId),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.tenantId),
  apiKeyId: text("api_key_id")
    .notNull()
    .references(() => apiKeys.apiKeyId),
  product: text("product").notNull().$type<UsageProduct>(),
  operation: text("operation").notNull(),
  inputType: text("input_type"),
  inputBytes: integer("input_bytes"),
  pageCount: integer("page_count"),
  extractedChars: integer("extracted_chars"),
  usageUnitType: text("usage_unit_type"),
  usageUnitCount: integer("usage_unit_count"),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const creditLedgerEntries = app.table("credit_ledger_entry", {
  ledgerEntryId: text("ledger_entry_id").primaryKey(),
  accountId: text("account_id")
    .notNull()
    .references(() => accounts.accountId),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.tenantId),
  entryType: text("entry_type").notNull().$type<LedgerEntryType>(),
  deltaCredits: bigint("delta_credits", { mode: "number" }).notNull(),
  balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
  sourceType: text("source_type").notNull(),
  sourceId: text("source_id"),
  idempotencyKey: text("idempotency_key").notNull(),
  requestId: text("request_id"),
  reason: text("reason"),
  metadata: jsonb("metadata").$type<Record<string, unknown> | null>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export type UsageRecordRow = typeof usageRecords.$inferSelect;
export type CreditLedgerEntryRow = typeof creditLedgerEntries.$inferSelect;

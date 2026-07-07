CREATE SCHEMA IF NOT EXISTS app;

CREATE TABLE IF NOT EXISTS app.auth_user (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  email_verified boolean NOT NULL DEFAULT false,
  image text,
  staff boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS auth_user_email_unique_idx
  ON app.auth_user (email);

CREATE TABLE IF NOT EXISTS app.auth_session (
  id text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ip_address text,
  user_agent text,
  user_id text NOT NULL REFERENCES app.auth_user (id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS auth_session_token_unique_idx
  ON app.auth_session (token);

CREATE INDEX IF NOT EXISTS auth_session_user_idx
  ON app.auth_session (user_id);

CREATE TABLE IF NOT EXISTS app.auth_account (
  id text PRIMARY KEY,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  user_id text NOT NULL REFERENCES app.auth_user (id) ON DELETE CASCADE,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_account_user_idx
  ON app.auth_account (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS auth_account_provider_account_unique_idx
  ON app.auth_account (provider_id, account_id);

CREATE TABLE IF NOT EXISTS app.auth_verification (
  id text PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.tenant (
  tenant_id text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('active', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.account (
  account_id text PRIMARY KEY,
  tenant_id text NOT NULL REFERENCES app.tenant (tenant_id),
  owner_user_id text NOT NULL REFERENCES app.auth_user (id),
  credit_balance bigint NOT NULL DEFAULT 0,
  status text NOT NULL CHECK (status IN ('active', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS account_owner_user_unique_idx
  ON app.account (owner_user_id);

CREATE UNIQUE INDEX IF NOT EXISTS account_tenant_unique_idx
  ON app.account (tenant_id);

CREATE TABLE IF NOT EXISTS app.api_key (
  api_key_id text PRIMARY KEY,
  account_id text NOT NULL REFERENCES app.account (account_id),
  tenant_id text NOT NULL REFERENCES app.tenant (tenant_id),
  name text NOT NULL,
  key_prefix text NOT NULL UNIQUE,
  key_hash text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('active', 'disabled')),
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.redaction_job (
  job_id text PRIMARY KEY,
  request_id text NOT NULL,
  account_id text NOT NULL REFERENCES app.account (account_id),
  tenant_id text NOT NULL REFERENCES app.tenant (tenant_id),
  api_key_id text NOT NULL REFERENCES app.api_key (api_key_id),
  status text NOT NULL CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'unsupported', 'expired')),
  input_source text NOT NULL CHECK (input_source IN ('text', 'file')),
  input_type_hint text CHECK (input_type_hint IN ('text', 'markdown', 'docx', 'pdf', 'pptx')),
  input_type text CHECK (input_type IN ('text', 'markdown', 'docx', 'pdf', 'pptx')),
  input_object_key text NOT NULL,
  input_filename text,
  input_size_bytes integer NOT NULL CHECK (input_size_bytes >= 0),
  effective_policy_json jsonb NOT NULL,
  request_metadata_json jsonb,
  redaction_style text NOT NULL DEFAULT 'mask' CHECK (redaction_style = 'mask'),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  locked_by text,
  lock_expires_at timestamptz,
  output_object_key text,
  output_filename text,
  output_mime_type text,
  output_size_bytes integer CHECK (output_size_bytes >= 0),
  output_expires_at timestamptz,
  detected_categories jsonb NOT NULL DEFAULT '[]'::jsonb,
  redaction_count integer CHECK (redaction_count >= 0),
  warnings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  error_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  settled_at timestamptz
);

CREATE INDEX IF NOT EXISTS redaction_job_queue_idx
  ON app.redaction_job (status, lock_expires_at, created_at);

CREATE INDEX IF NOT EXISTS redaction_job_tenant_idx
  ON app.redaction_job (tenant_id, job_id);

CREATE INDEX IF NOT EXISTS redaction_job_account_created_idx
  ON app.redaction_job (account_id, created_at);

CREATE INDEX IF NOT EXISTS redaction_job_unsettled_idx
  ON app.redaction_job (settled_at, status)
  WHERE settled_at IS NULL;

CREATE TABLE IF NOT EXISTS app.redaction_create_idempotency (
  idempotency_record_id text PRIMARY KEY,
  account_id text NOT NULL REFERENCES app.account (account_id),
  tenant_id text NOT NULL REFERENCES app.tenant (tenant_id),
  api_key_id text NOT NULL REFERENCES app.api_key (api_key_id),
  idempotency_key text NOT NULL,
  method text NOT NULL,
  path text NOT NULL,
  request_fingerprint text NOT NULL,
  job_id text NOT NULL REFERENCES app.redaction_job (job_id),
  response_status integer NOT NULL CHECK (response_status >= 100 AND response_status <= 599),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  UNIQUE (account_id, api_key_id, method, path, idempotency_key)
);

CREATE INDEX IF NOT EXISTS redaction_create_idempotency_expires_idx
  ON app.redaction_create_idempotency (expires_at);

CREATE TABLE IF NOT EXISTS app.usage_record (
  usage_record_id text PRIMARY KEY,
  request_id text NOT NULL,
  job_id text,
  account_id text NOT NULL REFERENCES app.account (account_id),
  tenant_id text NOT NULL REFERENCES app.tenant (tenant_id),
  api_key_id text NOT NULL REFERENCES app.api_key (api_key_id),
  product text NOT NULL CHECK (product = 'redact'),
  operation text NOT NULL,
  input_type text CHECK (input_type IN ('text', 'markdown', 'docx', 'pdf', 'pptx')),
  input_bytes integer CHECK (input_bytes >= 0),
  page_count integer CHECK (page_count >= 0),
  extracted_chars integer CHECK (extracted_chars >= 0),
  usage_unit_type text,
  usage_unit_count integer CHECK (usage_unit_count >= 0),
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product, operation, job_id)
);

CREATE INDEX IF NOT EXISTS usage_record_account_created_idx
  ON app.usage_record (account_id, created_at);

CREATE INDEX IF NOT EXISTS usage_record_created_idx
  ON app.usage_record (created_at);

CREATE TABLE IF NOT EXISTS app.credit_ledger_entry (
  ledger_entry_id text PRIMARY KEY,
  account_id text NOT NULL REFERENCES app.account (account_id),
  tenant_id text NOT NULL REFERENCES app.tenant (tenant_id),
  entry_type text NOT NULL CHECK (entry_type IN ('purchase', 'manual_grant', 'usage_charge', 'refund', 'adjustment')),
  delta_credits bigint NOT NULL CHECK (delta_credits <> 0),
  balance_after bigint NOT NULL,
  source_type text NOT NULL,
  source_id text,
  idempotency_key text NOT NULL UNIQUE,
  request_id text,
  reason text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS credit_ledger_entry_account_created_idx
  ON app.credit_ledger_entry (account_id, created_at);

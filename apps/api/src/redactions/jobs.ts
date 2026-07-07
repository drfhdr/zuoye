import { and, eq } from "drizzle-orm";

import type { ApiKeyAuthContext } from "../auth/api-key.js";
import type { createDatabase } from "../db/client.js";
import { redactionJobs, type RedactionJobRow } from "../db/schema.js";

type Database = ReturnType<typeof createDatabase>;

export const findJobForApiKey = async (
  database: Database,
  auth: ApiKeyAuthContext,
  jobId: string
): Promise<RedactionJobRow | null> => {
  const rows = await database.db
    .select()
    .from(redactionJobs)
    .where(and(eq(redactionJobs.jobId, jobId), eq(redactionJobs.tenantId, auth.tenantId)))
    .limit(1);

  return rows[0] ?? null;
};

export const findJobById = async (
  database: Database,
  jobId: string
): Promise<RedactionJobRow | null> => {
  const rows = await database.db
    .select()
    .from(redactionJobs)
    .where(eq(redactionJobs.jobId, jobId))
    .limit(1);

  return rows[0] ?? null;
};

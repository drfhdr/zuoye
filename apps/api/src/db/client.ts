import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import type { ApiConfig } from "../config.js";
import * as schema from "./schema.js";

export const createDatabase = (config: ApiConfig) => {
  const client = postgres(config.databaseUrl, {
    max: 5,
    prepare: false
  });

  return {
    client,
    db: drizzle(client, { schema })
  };
};

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env, hasDatabaseUrl } from "@/lib/env";
import * as schema from "@/lib/db/schema";

let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;
let sqlClient: ReturnType<typeof postgres> | null = null;

export function getDb() {
  if (!hasDatabaseUrl) {
    return null;
  }

  const client = getSqlClient();

  if (!client) {
    return null;
  }

  if (!dbInstance) {
    dbInstance = drizzle(client, { schema });
  }

  return dbInstance;
}

export function getSqlClient() {
  if (!hasDatabaseUrl) {
    return null;
  }

  if (!sqlClient) {
    sqlClient = postgres(env.DATABASE_URL!, {
      prepare: false,
      max: 1,
    });
  }

  return sqlClient;
}

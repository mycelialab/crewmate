import { defineConfig } from "drizzle-kit";

const defaultDatabaseUrl = "postgres://crewmate:crewmate@127.0.0.1:5432/crewmate";

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? defaultDatabaseUrl,
  },
  strict: true,
  verbose: true,
});

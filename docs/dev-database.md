# Local Database Bootstrap

This repo now includes a standard local Postgres setup and Drizzle migration workflow.

## Default local connection

Use this `DATABASE_URL` for the included Compose service:

`postgres://crewmate:crewmate@127.0.0.1:5432/crewmate`

## Commands

Start Postgres:

`docker compose up -d postgres`

Generate a migration from the current schema:

`npm run db:generate`

Apply committed migrations:

`npm run db:migrate`

Open Drizzle Studio:

`npm run db:studio`

## Notes

- `db:generate` can run without a live database because it derives SQL from [schema.ts](src/lib/db/schema.ts).
- `db:migrate` needs `DATABASE_URL` to point at a reachable Postgres instance.
- The app no longer falls back to mock data by default when `DATABASE_URL` is unset.
- To use local mock data intentionally, set `CREWMATE_ENABLE_MOCK_DATA=true`.

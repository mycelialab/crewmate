# Crewmate

**Topic-first AI workspace for solo knowledge workers.**

Crewmate is a personal, invite-only web app where you build your own AI assistants ("bots"), start a "topic" for each piece of work, and let those bots run in the background with real tools — web search, research briefs, structured extraction, and more. Every topic is a self-contained, durable workspace; every bot is a reusable specialist you author.

This repository contains the full product: the Next.js web app, the database schema, the background task worker, the runtime, and the tool/skill layer.

> **Status:** early MVP. The core loop works end-to-end and has been verified live; the UI is still being polished. Expect rough edges.

---

## What you get

- **Custom bots** — author your own AI specialists with identity, style, capabilities, and risk policy. No marketplace, no install path. Your bots, your workspace.
- **Topics** — the primary unit of work. Lightweight to create, durable, isolated. Each topic keeps its own thread, references, artifacts, and task history.
- **Background execution** — post a message, the worker picks it up, calls the model with a real tool loop, and streams progress back via SSE. You don't have to keep the tab open.
- **Real tools** — first-party web search, web extraction, and research briefs, plus a set of structured skills (topic summary, constraint extractor, structured reply, reference extractor, artifact draft, task decomposer).
- **Invite-only access** — Clerk-based auth with admin-managed invitations. No public signup.

The full product design lives in [`crewmate-prd-v0.2.md`](crewmate-prd-v0.2.md) and the open product decisions in [`docs/decision-log.md`](docs/decision-log.md).

---

## Quick start

Crewmate needs three things to run: PostgreSQL, an OpenAI-compatible LLM endpoint, and Clerk for auth (or local-open mode for development).

```bash
# 1. Database
docker compose up -d

# 2. Environment
cp .env.example .env.local
# Edit .env.local — see "Configuration" below

# 3. Install + migrate
npm install
npm run db:migrate

# 4. (optional) Seed a few sample bots and topics
npm run db:seed

# 5. Run
npm run dev          # web app at http://localhost:3000
npm run worker       # in another terminal — background task worker
```

For local development without Clerk, set `CREWMATE_DEV_LOCAL_AUTH=true` in `.env.local`. The app will run as a single dev user.

---

## Configuration

All configuration is environment-driven. See [`.env.example`](.env.example) for the full list.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `OPENAI_API_KEY` | yes | API key for your LLM provider |
| `OPENAI_BASE_URL` | yes (or empty) | Point to any OpenAI-compatible endpoint (LiteLLM, OpenRouter, self-hosted, etc.) |
| `OPENAI_MODEL` | yes | Model name to use for runtime calls |
| `OPENAI_EMBEDDING_MODEL` | yes | Embedding model for routing memories |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | yes (prod) | Clerk publishable key |
| `CLERK_SECRET_KEY` | yes (prod) | Clerk secret key |
| `CLERK_WEBHOOK_SIGNING_SECRET` | yes (prod) | For Clerk user sync webhook |
| `CREWMATE_ENABLE_MOCK_DATA` | no | Load seeded mock data on top of the DB |
| `CREWMATE_DEV_LOCAL_AUTH` | no | `true` to bypass Clerk and run as a single dev user |
| `CREWMATE_PUBLIC_SIGNUP_ENABLED` | no | Reserved for future public signup |
| `CREWMATE_INVITED_EMAILS` | no | Comma-separated allowlist |
| `CREWMATE_ADMIN_EMAILS` | no | Comma-separated admin allowlist |
| `CREWMATE_INVITE_REDIRECT_URL` | no | Where to send invited users after sign-in |

Never commit `.env.local`. Only `.env.example` is tracked.

---

## Architecture (short version)

```
Browser ── Next.js App Router (React 19, Tailwind v4)
            │
            ├─── route handlers in src/app/api/*
            │
            ├─── Postgres (Drizzle ORM)  ─── source of truth
            │
            └─── SSE (LISTEN/NOTIFY)  ◄─── real-time updates
                                            ▲
                                            │
                                     Background worker
                                     (src/scripts/task-worker.ts)
                                            │
                                            └─── LLM with tool loop
                                                  (src/lib/runtime + src/lib/tools)
```

- **Web app** — Next.js 16 App Router, React 19, Tailwind v4. Server Components by default, client islands for the live pane.
- **Database** — Postgres 17 + Drizzle. Schema in `drizzle/`. Nine migrations tracked.
- **Worker** — separate Node process (`npm run worker`). Pulls queued task runs, drives the model, persists events, emits live updates via Postgres `LISTEN/NOTIFY`.
- **Runtime** — OpenAI Chat Completions with tool calling. Skills (deterministic) and native tools (web search, extract, research) share a unified tool registry.
- **Auth** — Clerk for prod, `CREWMATE_DEV_LOCAL_AUTH` for local solo work.

Deeper details in [`docs/tech-plan.md`](docs/tech-plan.md).

---

## Development

```bash
npm run dev          # start web app with hot reload
npm run worker       # start the background worker
npm run worker:once  # drain the queue once and exit (good for local testing)
npm run db:generate  # generate a new migration from schema changes
npm run db:migrate   # apply pending migrations
npm run db:seed      # load seed data
npm run db:studio    # Drizzle Studio in the browser
npm run eval:runtime # run runtime evaluation fixtures
npm run lint
npm run build
```

---

## Layout

```
src/
├── app/           # Next.js App Router pages and route handlers
├── components/    # Client components (topic shell, panes, controls)
├── lib/
│   ├── auth/      # Clerk guards and invite sync
│   ├── data/      # Read models, write models, topic stream
│   ├── db/        # Drizzle client and schema
│   ├── runtime/   # Worker, executor, OpenAI adapter, eval fixtures
│   ├── skills/    # Skill registry and built-in skills
│   ├── tools/     # Native tools (web search, extract, research brief)
│   └── ...
├── scripts/       # CLI entrypoints (worker, seed, eval)
docs/              # Product PRD, decision log, tech plan
drizzle/           # SQL migrations
```

---

## License

[MIT](LICENSE)

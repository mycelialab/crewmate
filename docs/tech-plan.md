# Crew Web MVP Technical Plan

## 1. Objective

Build a web-first MVP for Crew that proves four product bets:

1. Bots can function as durable contact-like entities.
2. Topics can isolate project context better than long chats.
3. Hosted execution can continue beyond an active session.
4. Delegation and references can be transparent without exposing infrastructure complexity.

## 2. Approved Delivery Decisions

- Product target: single-user web MVP.
- Access target: invite-only beta with per-user workspaces and admin-managed access.
- Platform target: responsive web app, optimized for desktop and tablet, usable on mobile.
- Runtime target: request-response chat plus background continuation for long tasks.
- Bot config target: form-first, file-backed advanced mode.
- Marketplace target: deferred. The current app is workspace-first and does not route activation through discovery.
- Auth provider: `Clerk`.
- Real-time transport: `SSE`.
- Runtime deployment: separate worker service in the same repo.
- Reference scope: `summary snapshot` and `structured output` only in MVP.
- Background execution limits: 15-minute cap, 2 transient retries, heartbeat timeout cancellation.

## 3. Proposed Stack

### Frontend
- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS
- shadcn/ui or a thin custom component layer
- TanStack Query for server state
- Zustand for small client-side ephemeral UI state if needed

### Backend
- Next.js route handlers for thin web-facing APIs
- Separate worker service for background runs
- PostgreSQL as primary datastore
- Redis for queues, ephemeral state, and rate-limited job coordination

### Infra
- Vercel for the web app
- Fly.io, Railway, or a container platform for workers
- Supabase or Neon for managed Postgres
- Upstash Redis or managed Redis equivalent
- Object storage via S3-compatible bucket for artifacts and snapshots

### Auth
- Clerk with email and OAuth support

### AI/runtime layer
- OpenAI Responses API as the primary inference surface
- Tool orchestration in the worker service
- Structured events persisted to the database and streamed to clients

## 4. System Architecture

### Main components
- Web client
- Application API
- Runtime worker
- Relational database
- Queue and event bus
- Object storage

### Responsibility split

#### Web client
- Rendering
- Optimistic interactions
- Draft state
- Local cache

#### Application API
- Authenticated CRUD for bots, topics, messages, references, and tasks
- Validation and authorization
- Read models for dashboards and lists
- Triggering background runs

#### Runtime worker
- Execute model calls and tool calls
- Manage multi-step task progress
- Emit task events
- Dispatch delegations
- Persist outputs and artifacts

#### Database
- Source of truth for durable product state
- Event and status history

#### Object storage
- Structured outputs
- snapshots
- future file attachments

## 5. Data Model

### Core tables

#### users
- id
- external_auth_id
- email
- name
- role
- created_at

#### access_invites
- id
- email
- note
- invited_by_user_id nullable
- accepted_user_id nullable
- clerk_invitation_id nullable
- clerk_invitation_status nullable
- clerk_invitation_created_at nullable
- clerk_invitation_updated_at nullable
- accepted_at nullable
- last_authenticated_at nullable
- created_at

#### bots
- id
- user_id
- source_type (`starter`, `installed`, `custom`) with `custom` as the active product path
- name
- slug
- avatar_url
- description
- role_summary
- status (`active`, `archived`)
- created_at
- updated_at

#### bot_definitions
- id
- bot_id
- identity_md
- soul_md
- style_preset
- behavior_preset
- capability_flags JSONB
- delegation_policy JSONB
- risk_policy JSONB
- version
- updated_at

#### topics
- id
- bot_id
- title
- goal
- constraints
- lifecycle_status (`draft`, `active`, `paused`, `complete`, `archived`)
- latest_message_at
- created_at
- updated_at

#### messages
- id
- topic_id
- actor_type (`user`, `bot`, `system`)
- actor_bot_id nullable
- content_markdown
- message_type (`message`, `status`, `reference`, `delegation`, `result`)
- metadata JSONB
- created_at

#### task_runs
- id
- topic_id
- parent_task_run_id nullable
- initiating_message_id nullable
- bot_id
- delegated_from_bot_id nullable
- title
- status (`queued`, `running`, `waiting_confirmation`, `completed`, `failed`, `canceled`)
- runtime_mode (`foreground`, `background`, `delegated`)
- started_at
- finished_at
- last_heartbeat_at
- summary
- error_message nullable

#### task_events
- id
- task_run_id
- event_type
- payload JSONB
- created_at

#### references
- id
- topic_id
- source_topic_id
- source_message_id nullable
- source_artifact_id nullable
- reference_type (`snapshot`, `structured_output`, `file`)
- label
- metadata JSONB
- created_at

#### artifacts
- id
- topic_id
- task_run_id nullable
- artifact_type (`snapshot`, `report`, `structured_output`, `file`)
- storage_key
- mime_type
- title
- metadata JSONB
- created_at

## 6. API Surface

### Authenticated web APIs
- `GET /api/home`
- `GET /api/bots`
- `POST /api/bots`
- `GET /api/bots/:id`
- `PATCH /api/bots/:id`
- `GET /api/topics/:id`
- `POST /api/bots/:id/topics`
- `PATCH /api/topics/:id`
- `POST /api/topics/:id/messages`
- `GET /api/topics/:id/messages`
- `POST /api/topics/:id/references`
- `GET /api/activity`
- `GET /api/activity/logs`
- `POST /api/webhooks/clerk`

### Streaming
- Server-sent events channel for:
- new messages
- task status updates
- delegation progress
- completion events

SSE is sufficient for MVP and easier to operate than full duplex sockets.

## 7. Runtime and Execution Design

### Execution modes

#### Foreground
- User sends a message.
- API stores it and creates a task run.
- If the expected response is short, the worker processes immediately.
- Client receives streamed tokens or a completed message.

#### Background
- If the task crosses a duration or step threshold, worker marks it `background`.
- Topic shows a pinned running card.
- Worker continues asynchronously and emits progress events.

#### Delegated
- Current worker creates a child task run for a target bot.
- Parent topic receives a visible delegation message.
- Child result returns as both an artifact and a result message.

### Worker loop
1. Load topic context.
2. Load bot definition.
3. Load explicit references.
4. Build model input from user layer, bot layer, and topic layer.
5. Run model.
6. Detect one of:
   - direct answer
   - continue task
   - delegate subtask
   - require confirmation
7. Persist messages, events, and artifacts.
8. Publish state updates.

### Context assembly rules
- User layer: preferences and account-level defaults only.
- Bot layer: stable identity, style, capabilities, and permissions.
- Topic layer: messages, goal, constraints, references, and artifacts.
- External context enters only through explicit references or visible delegation outputs.

## 8. Bot Configuration Strategy

### MVP approach
- Store a canonical structured config in the database.
- Generate `identity.md` and `soul.md` from that config.
- Allow advanced users to edit generated files in the UI.
- On save, re-parse into the structured shape only for supported fields.

This avoids two equal sources of truth in v1.

### Capability model
- `chat`
- `planning`
- `coding`
- `research`
- `writing`
- `delegation_allowed`
- future tool flags

### Risk policy model
- none
- warn
- require_confirmation

## 9. Frontend Architecture

### Route structure
- `/`
- `/access`
- `/bots`
- `/bots/[botId]`
- `/bots/new`
- `/topics/[topicId]`
- `/activity`
- `/activity/logs`
- `/admin`
- `/admin/invites`

### Component boundaries
- App shell
- Bot card and bot profile modules
- Topic conversation renderer
- Composer
- Right-side topic inspector
- Task status card
- Delegation card
- Reference picker and reference pill

### State strategy
- Server state via TanStack Query
- Streaming state merged into query cache
- Composer draft in local component state
- Minimal global store for transient UI, not domain truth

## 10. Notifications and Re-entry

### MVP
- In-app notifications
- Email notification for completed background work if a session is not active

### Later
- Web push
- mobile push

## 11. Security and Permissions

### MVP scope
- Invite-only multi-user access with per-user data isolation
- Per-user ownership on all bots, topics, messages, artifacts
- Signed URLs for artifact access
- Server-side enforcement for high-risk confirmation gates

### Guardrails
- Delegation cannot target bots outside the current user workspace.
- Worker cannot bypass `require_confirmation` policies.
- All system-generated actions are event logged.

## 12. Performance and Reliability

### Performance targets
- Home page data < 500 ms from warm cache
- Topic open < 700 ms for standard topics
- New message acknowledgment < 200 ms

### Reliability controls
- Idempotent task enqueueing
- Task heartbeat and stuck-job reaper
- Message persistence before execution dispatch
- Retry policy for transient model/provider failures
- Hard timeout on background tasks

## 13. Observability

### Product telemetry
- create custom bot
- create topic
- send first topic message
- invite accepted
- first bot created after invite acceptance
- background task started
- delegation created
- task completed

### Engineering telemetry
- task latency
- task failure rate
- provider error rate
- queue depth
- streaming disconnect rate
- artifact storage failures

### Logging
- Structured logs with request id, task id, topic id, bot id, user id

## 14. Rollout Plan

### Phase 0: foundation
- Set up Next.js app, auth, database, migrations, design system, and basic shell

### Phase 1: core product loop
- Home
- Bots list
- Bot detail
- Create bot
- Topic creation
- Topic chat with persisted messages

### Phase 2: hosted execution
- Task runs
- background status cards
- SSE updates
- worker service

### Phase 3: controlled intelligence
- explicit references
- basic delegation model

### Phase 4: polish
- activity page
- richer artifacts
- notification settings
- mobile optimization

## 15. Suggested Build Order

1. Auth and app shell
2. Data model and migrations
3. Bots CRUD
4. Topics CRUD
5. Message persistence and topic rendering
6. Worker and task_runs
7. SSE task updates
8. References
9. Delegation
10. Admin and invite operations

## 16. Remaining Decisions

### Product
- Whether custom bot creation is available to all users immediately or gated behind an invite/feature flag in the first public beta

### Technical
- Whether artifacts are stored directly in object storage or proxied through the app

## 17. Recommendation

For the first implementation pass, optimize for clarity over maximal flexibility:

- one web app repo
- one relational database
- one background worker
- invite-only access with admin-operated rollout
- form-first bot config
- topic page as the dominant product surface

That is enough to validate the product thesis without prematurely building a marketplace platform or a generic agent framework.

# Next TODO

## Must Do Next

These four items are committed priorities and should all be completed.

### 1. Refresh Product Docs To Match The Current Product

Status: `completed`
Priority: `P1`

Goal:
- Remove outdated `curated starter bot` and old Home-flow language.
- Align the written product story with the current workspace-first, invite-aware application flow.

Primary files:
- [`docs/decision-log.md`](docs/decision-log.md)
- [`docs/web-app-design.md`](docs/web-app-design.md)
- [`docs/tech-plan.md`](docs/tech-plan.md)

Definition of done:
- Home/workspace semantics match the live app.
- No document still presents curated starter installs as the main user path.
- Invite-only and workspace-first language is consistent across these docs.

### 2. Unify API And Server Action Input Validation

Status: `completed`
Priority: `P1`

Goal:
- Replace ad hoc request checks with shared schema validation and a more consistent error shape.
- Raise the reliability bar before more entry points are added.

Primary files:
- [`src/app/actions.ts`](src/app/actions.ts)
- [`src/app/api/bots/route.ts`](src/app/api/bots/route.ts)
- [`src/app/api/topics/[topicId]/messages/route.ts`](src/app/api/topics/%5BtopicId%5D/messages/route.ts)

Definition of done:
- Request parsing uses explicit schemas for the main create/update flows.
- Validation failures return consistent user-facing error messages.
- Manual one-off `if (!field)` validation in these paths is reduced or removed.

### 3. Make Runtime Failures More Operable

Status: `completed`
Priority: `P2`

Goal:
- Move from passive observability to operator action.
- Add clearer triage and recovery paths for failed runs.

Primary files:
- [`src/lib/runtime/task-executor.ts`](src/lib/runtime/task-executor.ts)
- [`src/app/activity/logs/page.tsx`](src/app/activity/logs/page.tsx)

Definition of done:
- Failed runs expose at least one explicit operator action path such as retry or replay.
- Audit/log views make it clearer what failed and what can be done next.
- Runtime failure handling is documented in the product/operator flow.

### 4. Consolidate Admin Information Architecture

Status: `completed`
Priority: `P2`

Goal:
- Prevent `/admin` and `/admin/invites` from drifting into overlapping dashboards.
- Clarify which page is the overview and which page is the operating workbench.

Primary files:
- [`src/app/admin/page.tsx`](src/app/admin/page.tsx)
- [`src/app/admin/invites/page.tsx`](src/app/admin/invites/page.tsx)

Definition of done:
- `/admin` has a clearly scoped dashboard role.
- `/admin/invites` has a clearly scoped invitation-operations role.
- Navigation and copy reduce overlap and make the split obvious.

## Runtime And Eval

- Add richer audit-log filters:
  - bot
  - topic
  - event type
  - time range
- Improve `argumentSummary` quality for key tools:
  - `task-decomposer`
  - `reference-extractor`
  - `artifact-draft`
- Extend eval assertions beyond response/tool presence:
  - expected event sequence
  - invalid-argument handling
  - disabled-skill behavior across more tools

## Auth And Multi-User

- Decide the intended product mode:
  - open self-signup
  - invite-only beta
  - admin-provisioned accounts
- Add a first-class sign-up / onboarding path instead of relying on sign-in only
- Decide whether bot creation is available to every user by default or gated
- Add explicit invite and allowlist logic if beta access is restricted
- Add admin-facing controls for inviting and monitoring invited users

## Product Operations

- Persist more searchable runtime audit dimensions:
  - bot id
  - topic id
  - actor / user
  - event type
- Add exportable eval reports for regression comparison across commits

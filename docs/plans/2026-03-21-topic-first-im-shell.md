# Topic-First IM Shell Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the current dashboard and page-frame-heavy experience with a topic-first, Telegram-inspired three-column messaging shell where each topic is the primary unit of conversation, the default router bot is present from the start, and the right rail is artifacts-first.

**Architecture:** Keep the current database schema and most server actions intact for the first iteration. Reframe the product at the routing, read-model, and UI-composition layers: `/` becomes a topic inbox shell, topic detail becomes the main center pane, and bots become participants and routing agents inside topics instead of top-level navigation objects. Defer full participant-schema changes and multi-human collaboration writes until after the shell lands cleanly.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Tailwind CSS v4, Clerk, Drizzle ORM, Postgres.

---

## Product Decisions Locked

- The primary organizing object is the **topic**, not the bot.
- The app should feel like an IM, not a generic SaaS dashboard.
- The shell is **three-column**:
  - left: topic list, sorted by latest activity
  - center: active topic thread and composer
  - right: artifacts-first context rail
- Every new topic starts with a **default router bot**.
- Bots are participants inside topics, not the top-level navigation model.
- Humans can join topics as participants later, but they are not listed as primary navigation items.
- Cross-topic context is **suggested and requires confirmation** before import.
- The first pass should avoid a schema rewrite unless necessary.

## Non-Goals For This First Pass

- Do not implement full human participant management yet.
- Do not implement automatic cross-topic context import yet.
- Do not redesign the admin and invite workbench first.
- Do not solve full multi-bot concurrent ownership in the first pass.
- Do not keep the old homepage/dashboard as the default entry experience.

## Current Codebase Observations

- [src/app/page.tsx](src/app/page.tsx) is still a dashboard-style homepage with onboarding, stats, and bot/topic summary cards.
- [src/components/page-frame.tsx](src/components/page-frame.tsx) bakes in a marketing/dashboard page structure that is inappropriate for an IM shell.
- [src/components/crew-shell.tsx](src/components/crew-shell.tsx) is a workspace wrapper, but its navigation is bot/admin/activity oriented, not topic-inbox oriented.
- [src/app/topics/[topicId]/page.tsx](src/app/topics/[topicId]/page.tsx) already has the rough three-column data distribution:
  - left: sibling topics
  - center: message stream
  - right: task runs, references, files
- [src/lib/data/read-models.ts](src/lib/data/read-models.ts) already exposes enough topic, message, and task data to power the first shell, but the data is shaped for discrete pages rather than a unified topic inbox.
- The schema in [src/lib/db/schema.ts](src/lib/db/schema.ts) does not yet model topic participants explicitly, so the first pass should infer participation from existing bot/topic/task relationships and leave human participants as a planned extension.

## Target Experience

### Left Rail: Topic Inbox

- Topic-first list sorted by latest activity.
- Each row should show:
  - topic title
  - lead/router bot identity
  - latest message or task signal
  - activity state or unread-style cue
  - optional small status chips like `running`, `needs approval`, `failed`
- Persistent affordances:
  - `New Topic`
  - search/filter
  - optional lightweight view toggle later for archived/completed topics

### Center Pane: Active Topic

- Thread header should show:
  - topic title
  - current lead bot
  - participant summary
  - quick actions such as rename, new conversation, attach context
- Message stream should merge:
  - user messages
  - bot replies
  - system notices
  - delegation events
  - approval requests
  - task progress checkpoints
- Composer should feel like chat-first, not a form.
- Topic creation should happen through a lightweight compose flow, not the current heavy “Create Bot / Create Topic” form-first flow.

### Right Rail: Artifacts-First

- Default sections:
  - Artifacts
  - Attached Context
  - Active Tasks
  - Participants
- For the first pass, derive artifacts from:
  - task runs
  - task events
  - references
  - files
- This rail must feel like “what this topic has produced,” not generic settings.

## Implementation Strategy

- Use the current topic page as the structural seed, not the current homepage.
- Build a reusable topic-inbox shell component and move the app entrypoint to it.
- Reshape read models before rewriting too much UI so the components receive topic-first data.
- Keep routes stable where possible:
  - `/` should become the topic inbox shell
  - `/topics/[topicId]` can continue to exist, but should render through the same shell
- Keep bot settings/configuration pages secondary for now.

## Phases

1. Build the topic inbox shell and make it the default home experience.
2. Reshape read models to support topic-list rows and right-rail artifacts.
3. Replace page-frame-heavy screens with chat-native layout primitives.
4. Simplify topic creation around the default router bot.
5. Leave human participant writes and cross-topic import approval flows for follow-up work once the shell is solid.

### Task 1: Introduce a Topic-First Shell Read Model

**Files:**
- Modify: `src/lib/data/read-models.ts`
- Modify: `src/app/api/home/route.ts`
- Reference: `src/lib/data/topic-stream.ts`
- Reference: `src/lib/db/schema.ts`

**Step 1: Add a dedicated topic inbox read model**

Add a new server read model function in `src/lib/data/read-models.ts` that returns:

- `topics`: ordered by latest activity
- `selectedTopic`: optional hydrated topic detail
- `leftRailSummary`: counts/state for inbox behavior

Each topic row should include:

```ts
{
  id: string;
  title: string;
  leadBotName: string;
  leadBotId: string;
  preview: string;
  lastActivityAt: string;
  status: "active" | "running" | "waiting" | "failed" | "complete";
  unreadCount: number;
  hasRunningTask: boolean;
}
```

For the first pass:
- derive `preview` from latest message or task update
- derive `status` from topic status plus newest task state
- set `unreadCount` to `0` if no real per-user read tracking exists yet

**Step 2: Keep `getTopicDetailReadModel` but enrich it for the right rail**

Extend the existing topic detail shape to include a dedicated `artifacts` section rather than forcing the UI to infer everything ad hoc:

```ts
artifacts: {
  taskCards: Array<...>;
  references: string[];
  files: string[];
  attachedContext: Array<...>;
  participants: Array<...>;
}
```

For the first pass:
- `participants` should at least include the host and lead bot conceptually
- `attachedContext` can be an empty array with a stable type

**Step 3: Update `/api/home` to return the topic-first shell payload**

Run:

```bash
npm run lint
```

Expected:
- PASS

**Step 4: Commit**

```bash
git add src/lib/data/read-models.ts src/app/api/home/route.ts
git commit -m "Add topic inbox shell read model"
```

### Task 2: Create New Shell Primitives For Messaging Layout

**Files:**
- Create: `src/components/topic-inbox-shell.tsx`
- Create: `src/components/topic-list-pane.tsx`
- Create: `src/components/topic-thread-pane.tsx`
- Create: `src/components/topic-artifacts-pane.tsx`
- Modify: `src/components/crew-shell.tsx`
- Reference: `src/components/status-pill.tsx`

**Step 1: Build a three-column shell component**

Create `topic-inbox-shell.tsx` that composes:
- left topic list
- center thread pane
- right artifacts pane

Use responsive behavior:
- desktop: three columns
- tablet: collapsible right rail
- mobile: topic list and thread as stacked navigation states

**Step 2: Build the left rail**

Create `topic-list-pane.tsx` with:
- app identity
- topic search input
- `New Topic` action
- topic rows sorted by latest activity

Each row should be visually chat-native, not a card grid.

**Step 3: Build the center pane**

Create `topic-thread-pane.tsx` with:
- topic header
- message stream
- composer
- task/event rendering inline in the stream

**Step 4: Build the right rail**

Create `topic-artifacts-pane.tsx` with artifact-first sections:
- artifacts
- attached context
- active tasks
- participants

**Step 5: Run lint**

Run:

```bash
npm run lint
```

Expected:
- PASS

**Step 6: Commit**

```bash
git add src/components/topic-inbox-shell.tsx src/components/topic-list-pane.tsx src/components/topic-thread-pane.tsx src/components/topic-artifacts-pane.tsx src/components/crew-shell.tsx
git commit -m "Create topic-first messaging shell components"
```

### Task 3: Replace The Homepage With The Topic Inbox

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/components/crew-shell.tsx`
- Reference: `src/app/topics/[topicId]/page.tsx`

**Step 1: Remove dashboard-style homepage framing**

Replace the current onboarding/stat/grid layout in `src/app/page.tsx` with the topic inbox shell.

Behavior:
- if there are topics, select the most recently active one by default
- if there are no topics, show an empty-state conversation starter inside the shell rather than a marketing dashboard

**Step 2: Simplify global navigation**

In `src/components/crew-shell.tsx`:
- make topic inbox the dominant navigation mode
- demote bot management, activity, and admin links to secondary actions
- remove dashboard-feeling elements that compete with the IM shell

**Step 3: Run lint**

Run:

```bash
npm run lint
```

Expected:
- PASS

**Step 4: Manually verify**

Run:

```bash
npm run dev -- --hostname 0.0.0.0 --port 3000
```

Verify:
- `/` opens into a topic-first shell
- no dashboard card grid is visible
- empty state still feels like chat, not SaaS onboarding

**Step 5: Commit**

```bash
git add src/app/page.tsx src/components/crew-shell.tsx
git commit -m "Replace dashboard home with topic inbox shell"
```

### Task 4: Rebuild Topic Detail Through The Same Shell

**Files:**
- Modify: `src/app/topics/[topicId]/page.tsx`
- Modify: `src/components/topic-thread-pane.tsx`
- Modify: `src/components/topic-artifacts-pane.tsx`

**Step 1: Make topic pages render via the same shell primitives**

Refactor `src/app/topics/[topicId]/page.tsx` so it uses the new shell components instead of hand-assembling a separate three-column page.

**Step 2: Normalize message/event rendering**

Ensure the thread pane can render:
- system messages
- user messages
- bot messages
- delegation/task blocks

without page-specific branching duplicated across routes.

**Step 3: Normalize right-rail rendering**

Ensure task runs, files, references, and participant summary all render in the same artifacts-first structure.

**Step 4: Run lint**

Run:

```bash
npm run lint
```

Expected:
- PASS

**Step 5: Manual verification**

Verify:
- `/topics/[topicId]` matches `/` shell layout
- switching between topics feels like navigating a messaging client
- task progress remains visible in both center and right panes

**Step 6: Commit**

```bash
git add src/app/topics/[topicId]/page.tsx src/components/topic-thread-pane.tsx src/components/topic-artifacts-pane.tsx
git commit -m "Unify topic detail with messaging shell"
```

### Task 5: Simplify Topic Creation Around The Router Bot

**Files:**
- Modify: `src/app/actions.ts`
- Modify: `src/app/page.tsx`
- Modify: `src/components/topic-list-pane.tsx`
- Modify: `src/app/bots/[botId]/page.tsx`
- Reference: `src/lib/data/write-models.ts`

**Step 1: Define the first-pass router-bot convention**

Implement a deterministic default router selection for new topics.

First-pass fallback order:
- explicit router bot if a config exists later
- otherwise first active bot for the user
- otherwise empty-state prompt to create the first bot

Do not block this pass on a new database setting unless absolutely required.

**Step 2: Replace the current heavy topic creation form**

The new-topic entry should feel like a lightweight “start conversation” action.

Required fields:
- title
- initial prompt or goal

Optional fields:
- constraints

Do not make the user choose a bot up front in the first interaction.

**Step 3: Demote bot-page topic creation**

Keep bot detail pages usable, but stop making them the primary place where topics are born.

**Step 4: Run lint**

Run:

```bash
npm run lint
```

Expected:
- PASS

**Step 5: Manual verification**

Verify:
- creating a topic from the left rail works
- the new topic opens directly into the conversation shell
- the topic has a visible lead/router bot

**Step 6: Commit**

```bash
git add src/app/actions.ts src/app/page.tsx src/components/topic-list-pane.tsx src/app/bots/[botId]/page.tsx
git commit -m "Make new topics router-first and chat-native"
```

### Task 6: Tighten Terminology And Remove Dashboard Language

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/app/bots/[botId]/page.tsx`
- Modify: `src/app/bots/new/page.tsx`
- Modify: `src/app/access/page.tsx`
- Modify: `src/components/crew-shell.tsx`

**Step 1: Replace generic SaaS language**

Audit and replace language such as:
- “Installed Bots”
- “Create Your First Bot”
- “Ops Overview”
- “Topics are explicit work containers”

Use language that matches the new model:
- topics
- conversations
- router
- participants
- artifacts

**Step 2: Keep bot configuration secondary**

Bot pages should read as specialist configuration, not the main mode of using the product.

**Step 3: Run lint**

Run:

```bash
npm run lint
```

Expected:
- PASS

**Step 4: Commit**

```bash
git add src/app/page.tsx src/app/bots/[botId]/page.tsx src/app/bots/new/page.tsx src/app/access/page.tsx src/components/crew-shell.tsx
git commit -m "Align product language with topic-first messaging"
```

### Task 7: Verification Sweep

**Files:**
- No source changes required unless bugs are found

**Step 1: Lint**

Run:

```bash
npm run lint
```

Expected:
- PASS

**Step 2: Smoke test core routes**

Run the dev server and verify:
- `/`
- `/topics/[topicId]`
- `/bots/[botId]`
- `/activity`
- `/admin`

Check:
- hydration is clean
- layout is consistent
- topic switching works
- right rail renders artifacts correctly

**Step 3: Record follow-up gaps**

Create a short follow-up checklist for:
- human participants
- explicit router-bot configuration
- per-topic unread/read tracking
- cross-topic context approval UI
- mobile topic list behavior

**Step 4: Commit final polish if needed**

```bash
git add .
git commit -m "Polish topic-first messaging shell rollout"
```

## Follow-Up Design Tasks After First Implementation

- Add explicit topic participants table and UI for humans plus multiple bots.
- Add router-bot configuration instead of inferred default selection.
- Add topic-level read state and unread counts.
- Add approval UI for importing context from other topics.
- Add richer artifact typing instead of task-run-derived sections only.
- Add better mobile pane transitions.

## Risks

- If the shell rewrite is attempted before data shaping, UI code will become brittle and duplicate topic/task mapping logic.
- If bots remain first-class nav items in the primary shell, the product will feel split-brain.
- If the right rail becomes settings-heavy instead of artifact-heavy, the app will slide back into generic SaaS patterns.
- If topic creation still asks users to choose a bot first, the main UX benefit is lost.

## Success Criteria

- Opening `/` feels like entering a messaging client, not a dashboard.
- Users can start a new topic without deciding a bot first.
- The active topic thread is the dominant surface.
- The right rail clearly shows what the topic has produced.
- Bots feel like specialists inside the work, not the main navigation burden.

Plan complete and saved to `docs/plans/2026-03-21-topic-first-im-shell.md`. Two execution options:

**1. Subagent-Driven (this session)** - I dispatch fresh subagent per task, review between tasks, fast iteration

**2. Parallel Session (separate)** - Open new session with executing-plans, batch execution with checkpoints

Which approach?

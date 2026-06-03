# Chat-First Hardening Plan

## Goal

Make the app read as a real chat client the next time it is opened locally.

That means:

- topic creation must not fail when no user bot exists yet
- local development should have real seeded database data
- `/` should behave like a chat inbox, not a dashboard
- the left side should be a topic list, not a metrics/form stack
- the center and right panes should stay empty until a topic is selected
- topic creation should be invoked from a button, not shown as a standing form

## Current Problems

### 1. Router topic creation is broken

[src/lib/data/write-models.ts](src/lib/data/write-models.ts) currently throws:

`No bot available to route this topic.`

`createTopicWithDefaultBot()` assumes the signed-in user already has a bot row. That conflicts with the intended product model where the router bot is the guaranteed first contact.

### 2. Local data is too thin

The app can run against a real local database, but there is no reliable seed path that makes the UI look like a believable chat product.

The result is that the shell is judged against sparse or broken data, which hides whether the UX is actually working.

### 3. `/` still behaves like a product homepage

[src/app/page.tsx](src/app/page.tsx) currently auto-selects the first topic. That makes the app feel like a dashboard entry view instead of a chat inbox where the user selects a conversation.

### 4. The left rail still has dashboard chrome

[src/components/topic-list-pane.tsx](src/components/topic-list-pane.tsx) still contains:

- metrics cards
- inbox-flow chrome
- embedded new-topic slot

That keeps the product looking like a management app with chat styling layered on top.

### 5. Topic creation is overexposed

[src/components/router-topic-forms.tsx](src/components/router-topic-forms.tsx) still renders visible creation forms directly into the shell. That interrupts the IM illusion.

## Target State

### Home route

- left rail shows topics only
- center is empty when no topic is selected
- right rail is empty when no topic is selected
- selecting a topic moves the user into `/topics/[topicId]`

### Topic creation

- creation starts from a `New Chat` button
- clicking it opens a lightweight chat-native compose surface
- recommendation for first pass: modal or overlay, not an embedded side form

### Data

- local DB contains a router bot
- local DB contains several specialist bots
- local DB contains several topics with realistic last-message previews
- local DB contains messages, task states, participants, and context proposals

## Implementation Phases

### Phase 1. Fix router-bot resolution

Goal:

- `createTopicWithDefaultBot()` must always be able to resolve a router bot for local use

Plan:

- introduce a stable default router-bot resolution path
- if no router bot exists for the current local user, create or seed one
- remove the assumption that topic creation requires a pre-existing custom bot

Likely files:

- [src/lib/data/write-models.ts](src/lib/data/write-models.ts)
- possibly [src/lib/db/schema.ts](src/lib/db/schema.ts) if router identification needs persistence

### Phase 2. Add reproducible local seed data

Goal:

- running local dev should show a populated chat product against the real database

Plan:

- add a tracked seed script
- seed:
  - router bot
  - specialist bots
  - topics
  - user/bot messages
  - task runs
  - participants
  - context proposals/approved context
- keep it deterministic enough for repeated local use

Likely files:

- new seed script under `src/scripts/`
- possibly `package.json` for a seed command

### Phase 3. Make `/` a true unselected inbox

Goal:

- home route should not pre-open a conversation

Plan:

- stop auto-selecting the first topic on `/`
- only open a topic when URL explicitly names one
- use empty center and right panes on the home route

Likely files:

- [src/app/page.tsx](src/app/page.tsx)
- [src/components/topic-inbox-shell.tsx](src/components/topic-inbox-shell.tsx)

### Phase 4. Remove dashboard chrome from the left rail

Goal:

- the left side should read like a messenger inbox

Plan:

- strip or reduce:
  - metrics cards
  - inbox-flow promo block
  - embedded creation form
- keep:
  - search
  - lightweight filters if still useful
  - topic rows
  - `New Chat` action

Likely file:

- [src/components/topic-list-pane.tsx](src/components/topic-list-pane.tsx)

### Phase 5. Move creation behind a button-driven surface

Goal:

- topic creation should feel like opening a new conversation, not editing a record

Plan:

- replace visible `RouterTopicQuickStartForm` on the left rail with a button
- use a modal, drawer, or overlay for topic creation
- recommendation: modal first
  - faster to integrate
  - preserves shell structure
  - avoids turning a pane into a form page

Likely files:

- [src/components/topic-list-pane.tsx](src/components/topic-inbox-shell.tsx)
- [src/components/router-topic-forms.tsx](src/components/router-topic-forms.tsx)

### Phase 6. Quiet the empty states

Goal:

- unselected state should look like a dormant chat canvas, not onboarding copy

Plan:

- center empty state should be visually quiet
- right rail empty state should be subdued
- no large CTA blocks unless triggered by explicit creation intent

Likely files:

- [src/components/topic-inbox-shell.tsx](src/components/topic-inbox-shell.tsx)
- [src/components/topic-artifacts-pane.tsx](src/components/topic-artifacts-pane.tsx)

## Execution Strategy

Parallelization should follow the pattern that has already worked in this repo:

- keep shared semantics on the main rollout:
  - router resolution
  - seed path
  - route selection logic
- delegate disjoint UI slices:
  - left rail cleanup
  - shell empty-state behavior
  - new-chat surface

## Immediate Next Move

Do this first:

1. Fix router-bot resolution in the write model.
2. Add a real local seed path for bots/topics/messages.
3. Then simplify the home route and left rail.

Reason:

Without a guaranteed router bot and realistic DB data, the UI still gets tested in a broken or sparse state. That makes it hard to judge whether the shell actually reads like chat.

## Definition Of Done

This plan is done when all of the following are true:

- creating a topic on local dev never throws `No bot available to route this topic`
- a seed command can populate the local DB with believable chat data
- opening `/` shows a topic list on the left and empty center/right panes
- the left rail no longer looks like a dashboard
- the creation form is not always visible
- creating a topic is initiated from a `New Chat` button
- the overall app reads visually and behaviorally like a chat client first

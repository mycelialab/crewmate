# Crew MVP Decision Log

This document lists the main decisions that still need to be settled before implementation, along with a recommended default for the first MVP.

## 1. Product Decisions

### 1.1 Target user
- Decision: Who is the first release for?
- Recommendation: AI-heavy individual knowledge workers.
- Why: This group is most likely to understand why bots, topics, and background execution matter. It reduces onboarding pressure versus trying to serve mainstream users too early.
- Tradeoff: Smaller initial market, but much stronger chance of finding real product pull.

### 1.2 First-run primary CTA
- Decision: Should onboarding push users to install a bot or create one?
- Recommendation: `Create a bot` first.
- Why: The current product path is workspace-first and user-owned. Users enter an empty but explicit workspace, create one specialist, then open a topic under it.
- Tradeoff: Slightly more setup on first run, but the mental model stays consistent with the rest of the product.

### 1.3 First-run surface ownership
- Decision: Should first-run activation happen on `Home` or in a separate `Discover` page?
- Recommendation: Use `Home` as a workspace re-entry and first-run guidance surface. Do not route first-run activation through a marketplace-like `Discover` page.
- Why: The app now leads with an empty workspace, bot creation, topic creation, and visible execution. `Discover` is not part of the current product path.
- Tradeoff: Less editorial merchandising, but a cleaner and more durable product story.

### 1.4 Custom bot creation in MVP
- Decision: Should users be allowed to create custom bots in the first public build?
Recommendation: Yes, and make it the primary activation path.
- Why: The implemented system is built around durable user-owned bots with configurable skills, not installation of a starter catalog.
- Tradeoff: Slightly more authoring burden up front, but much better alignment with the product’s long-term shape.

### 1.5 Multi-user access mode
- Decision: Should the first hosted release be open signup or controlled access?
- Recommendation: Controlled invite-only beta with admin-managed invitations.
- Why: This matches the current authentication and admin tooling, including Clerk invitations, invite lifecycle tracking, and admin overview pages.
- Tradeoff: Slower top-of-funnel growth, but much better operational control during early rollout.

### 1.6 Topic visibility
- Decision: Are topics first-class or hidden behind advanced usage?
- Recommendation: Make topics explicit and first-class.
- Why: Topic isolation is one of the product’s core differentiators. Hiding it weakens the concept too much.
- Tradeoff: Slightly more complexity up front, so topic creation must be lightweight.

### 1.7 Topic creation friction
- Decision: How much information is required to create a topic?
- Recommendation: Require only title, with optional goal and constraints.
- Why: Users should be able to start quickly. Richer structure can be added inline after creation.
- Tradeoff: Some topics will start underspecified, but the product will feel lighter.

### 1.8 MVP reference scope
- Decision: What kinds of references should ship first?
- Recommendation: Support `summary snapshot` and `structured output` first. Defer general files.
- Why: These are the cleanest forms of explicit reuse and avoid dragging file management into the MVP.
- Tradeoff: Less flexibility early, but much simpler UX and storage design.

### 1.9 Delegation transparency
- Decision: How visible should delegation be?
- Recommendation: Always show target bot, subtask name, status, elapsed time, and result return.
- Why: Hidden delegation undermines trust. The PRD already leans toward transparency.
- Tradeoff: Slightly denser UI, but much better user confidence.

### 1.10 High-risk actions
- Decision: What should require confirmation?
- Recommendation: Start with a narrow set:
- external side effects
- irreversible operations
- expensive multi-step runs above a spend threshold
- Why: Confirmation should protect users without turning the app into a permission maze.
- Tradeoff: Some gray-area actions will need policy tuning later.

### 1.11 Activity page timing
- Decision: Should `Activity` ship in the first MVP?
- Recommendation: No. Put essential task status inside the topic page first.
- Why: The topic page is the true work surface. A separate activity page is useful, but not required to validate the loop.
- Tradeoff: Less global visibility early, but better focus.

## 2. Technical Decisions

### 2.1 Auth provider
- Decision: `Clerk` or `Auth.js`?
- Recommendation: `Clerk`.
- Why: Faster setup, good hosted UX, and less auth edge-case work for an MVP.
- Tradeoff: More vendor dependency than `Auth.js`.

### 2.2 Real-time transport
- Decision: `SSE` or `WebSocket`?
- Recommendation: `SSE`.
- Why: The MVP mainly needs server-to-client updates for messages and task progress. SSE is simpler to operate and easier to fit into a web-first product.
- Tradeoff: Less flexible than WebSockets if later you need richer duplex interaction.

### 2.3 Worker deployment shape
- Decision: Same deployment or separate worker service?
- Recommendation: Separate worker service, same repo.
- Why: Background execution is central to the product and should not depend on web process lifecycle limits.
- Tradeoff: Slightly more infrastructure complexity from day one.

### 2.4 Queue and runtime backbone
- Decision: What handles background work?
- Recommendation: Redis-backed queue with explicit `task_runs` persisted in Postgres.
- Why: Simple, proven, and enough for MVP reliability and visibility.
- Tradeoff: Another moving part, but necessary for hosted execution.

### 2.5 Artifact storage path
- Decision: Direct object storage or app-proxied access?
- Recommendation: Store artifacts in object storage, access them through signed URLs.
- Why: It keeps binary or larger payloads out of the app server and scales more cleanly.
- Tradeoff: Slightly more integration work than storing everything in Postgres.

### 2.6 Source of truth for bot config
- Decision: Are form fields or editable files canonical?
- Recommendation: Structured form-backed config is canonical in MVP.
- Why: Two equal sources of truth will create sync ambiguity immediately.
- Tradeoff: Advanced file editing is somewhat constrained until a later version.

### 2.7 Bot file round-tripping
- Decision: How much edited markdown should parse back into config?
- Recommendation: Only parse supported sections; preserve unsupported content as raw advanced notes if needed.
- Why: Full markdown round-tripping is fragile and unnecessary in v1.
- Tradeoff: Advanced users lose some freedom, but product behavior stays predictable.

### 2.8 Data truth split
- Decision: What is local-first versus cloud-truth?
- Recommendation:
- Cloud is source of truth for bots, topics, messages, task state, references, and artifacts.
- Client only owns drafts, local cache, and transient UI state.
- Why: This matches the PRD’s hosted-execution model and avoids sync confusion.
- Tradeoff: Slightly less offline power, but much cleaner mental model.

### 2.9 Background task limits
- Decision: What limits should MVP enforce?
- Recommendation:
- max single background run: 15 minutes
- max retries for transient failure: 2
- cancel stalled tasks after heartbeat timeout
- spend threshold for confirmation on unusually expensive runs
- Why: Hosted execution without limits will create cost and reliability problems fast.
- Tradeoff: Some legitimate long-running work will need manual restart or chunking.

### 2.10 Delegation guardrails
- Decision: What should be allowed in automated delegation?
- Recommendation:
- only to bots in the same user workspace
- only when source bot has delegation permission
- only for declared capabilities
- never bypass risk confirmation rules
- Why: Delegation is valuable, but unsafe if it becomes an unrestricted internal agent network.
- Tradeoff: Less autonomy, but much better predictability.

### 2.11 Marketplace timing
- Decision: Do we build a real marketplace now?
- Recommendation: No. Keep marketplace/discovery mechanics out of the current product path.
- Why: The implemented app is centered on user-created bots, per-user workspaces, and invite-based rollout. A marketplace would add product surface without helping the current validation goal.
- Tradeoff: Less breadth and merchandising, but better focus on the core loop.

## 3. Recommended Approval Order

If you want to settle the highest-impact items first, review them in this order:

1. Target user
2. First-run CTA and access mode
3. Whether custom bot creation is in MVP
4. Topic creation friction and reference scope
5. High-risk action policy
6. Auth provider
7. SSE vs WebSocket
8. Worker deployment shape
9. Background task limits

## 4. My Default MVP Package

If you want a single coherent default to approve quickly, I recommend this package:

- Audience: AI-heavy solo knowledge workers
- Access mode: invite-only beta with admin-managed invitations
- Onboarding: create a bot from Home, then open a topic
- Core pages: Home, Bots, Bot Detail, Topic, Create Bot, Activity, Access, Admin
- Topics: explicit, lightweight creation
- References: summary snapshots and structured outputs only
- Delegation: visible by default, limited to the current workspace and capability boundaries
- Auth: Clerk
- Real-time: SSE
- Runtime: separate worker service in same repo
- Storage truth: cloud-first for all durable state
- Bot config: structured form as source of truth, markdown as advanced layer
- Background limits: 15-minute run cap with retries and heartbeat timeout

This package is the smallest version that still proves the product thesis.

# Crew Web App Design

## 1. Product Frame

### Product thesis
Crew is an agent-native collaboration app where bots are managed like contacts and work happens inside project-like topics. The web app should make three ideas immediately legible:

1. A bot is a long-lived specialist, not a one-off prompt surface.
2. A topic is an isolated project thread, not just another chat room.
3. Work can continue after the user leaves because execution is hosted.

### Approved MVP stance
The following decisions are now treated as settled for the first web release:

- Target user: AI-heavy individual knowledge workers.
- Primary onboarding CTA: create a bot first, then create a topic.
- Topic visibility: explicit first-class navigation, not hidden advanced functionality.
- Bot configuration: form-first with an advanced file-backed view.
- Runtime level: chat-driven tasks plus background continuation, no scheduled or fully autonomous agents.
- Collaboration scope: invite-only multi-user beta with per-user workspaces and admin-managed access.

These choices match the PRD's strongest differentiated value while keeping the product learnable.

## 2. Design Principles

### Contacts first
Bots should feel like stable collaborators. The UI should favor identity, specialty, and recency over generic model controls.

### Topics are workspaces
Every meaningful task should land in a topic with its own goal, history, references, status, and delegation trail.

### Transparency over magic
Delegation and background execution must be visible. Users should understand what is happening without learning agent infrastructure.

### Mobile-aware desktop
The first product is web, but the structure should compress cleanly to tablet and mobile. Avoid desktop-only interaction patterns.

### Progressive depth
Basic use should not require understanding definition files, references, or delegation rules. Advanced controls should be available without dominating the default UI.

## 3. Information Architecture

### MVP navigation
- Home
- Bots
- Create Bot
- Topic
- Activity
- Access
- Admin

### Phase 2 navigation
- Settings

### Global shell
- Left sidebar for primary navigation and recent bots
- Top bar for search, notifications, and account
- Main panel for page content
- Context side panel on detail-heavy screens such as Topic

## 4. Core User Flows

### Flow 1: First-run activation
1. User signs in.
2. If the account is invited but the workspace is empty, Home explains the workspace-first path and points to `Create Bot`.
3. User creates one specialist bot.
4. Bot detail opens with a prominent `New Topic` action.
5. User creates a topic from a light template: name, goal, constraints.
6. Topic chat opens and the first message starts a visible task run.

### Flow 2: Return user continues work
1. User lands on Home.
2. Recent topics and running tasks are shown above everything else.
3. User re-enters the latest topic in one click.
4. If work is in progress, the topic shows a live status card at the point of latest activity.

### Flow 3: Create a personal bot
1. User enters `Create Bot`.
2. They complete a guided form with name, role, style, capabilities, and allowed delegation targets.
3. Optional advanced tab exposes file-backed definitions like `identity.md` and `soul.md`.
4. Saved bot appears in Bots and can immediately host topics.

### Flow 4: Cross-topic reference
1. Inside a topic, user clicks `Reference`.
2. They search topics and select a summary snapshot or structured artifact.
3. The inserted reference appears as a visible citation card in chat and in the topic side panel.
4. The bot can use the referenced artifact, but not silently absorb the entire source topic.

### Flow 5: Delegation and background run
1. Bot decides a subtask belongs to another bot.
2. Topic stream shows a delegation card with target bot, subtask, status, and elapsed time.
3. User may continue chatting or leave the page.
4. Returned results enter the same topic as a structured sub-result.
5. Primary bot synthesizes and continues the main task.

## 5. Screen Design

## 5.1 Home

### Purpose
Provide a high-signal re-entry point and a clear first-run path for empty workspaces.

### Layout
- Hero strip with one dominant action: `Create Bot`
- Recent Topics list
- Running Now panel
- Installed Bots panel
- Workspace loop explainer for empty or early-stage workspaces

### Key behaviors
- If the user has no bots, explain the three-step workspace loop: create bot, open topic, inspect execution.
- If the user has active work, prioritize resuming existing topics over creating new ones.

## 5.2 Bots

### Purpose
Reinforce the contact model.

### Layout
- Search and filters at top
- Bot cards with avatar, specialty, topic count, last activity, and run status
- `New Bot` CTA

### Key behaviors
- Default sort is recent activity, not alphabetical.
- Each card has fast actions: open, new topic, edit.

## 5.3 Bot Detail

### Purpose
Explain who the bot is and organize the work under it.

### Layout
- Header with avatar, name, description, status
- Capabilities section
- Delegation targets section
- Topics list
- Settings preview

### Key behaviors
- `New Topic` is the primary action.
- Topic rows show status, updated time, and last message summary.
- Advanced bot settings are hidden behind an explicit edit flow.

## 5.4 Topic

### Purpose
Serve as the main work surface.

### Layout
- Left column: current bot and topic list
- Center: conversation stream and composer
- Right column: goal, constraints, references, delegations, files

### Message types
- User message
- Bot response
- System event
- Delegation card
- Reference card
- Task result card

### Composer actions
- Send message
- Attach file placeholder
- Add reference
- Mark topic complete or paused

### Key behaviors
- Topic metadata is editable inline from the right panel.
- Long-running work pins a status module near the latest relevant message.
- System events are plain-language, not infrastructure language.
- Citation and delegation history remain visible and auditable.

## 5.5 Create Bot

### Purpose
Let advanced users make a durable specialist without forcing prompt engineering jargon.

### Layout
- Guided form sections: Basics, Working Style, Capabilities, Delegation, Advanced
- Live preview card on the side

### Defaults
- Tone presets such as Direct, Thoughtful, Strict, Warm
- Behavior presets such as Ask First, Act Fast, Structured Output
- Tool permissions as toggles, not raw config

### Advanced mode
- Split view of form fields and generated definition files
- Files are editable, but the form remains source of truth in MVP to avoid sync ambiguity

## 5.6 Activity

### Purpose
Make background execution and delegation trustworthy.

### Layout
- Filters for running, done, failed, waiting
- Activity cards grouped by recency
- Audit/log entry point for deeper runtime inspection

### Current state
`Activity` ships in the current app and complements topic-level status views with broader operational visibility.

## 6. Interaction Model

### Conversation model
- A topic is always attached to exactly one primary bot.
- All history shown in a topic belongs to that topic only.
- External information enters through explicit reference cards or visible delegation events.

### Topic lifecycle
- Draft
- Active
- Paused
- Complete
- Archived

### Bot lifecycle
- Drafted
- Active
- Archived

### Delegation rules
- Delegation may happen automatically when the source bot is allowed to delegate and a target bot exists in the same workspace.
- High-risk categories require user confirmation before dispatch.
- Delegated work returns to the parent topic; it does not silently create shared hidden threads.

## 7. Visual Direction

### Product mood
Quietly technical and editorial rather than playful chatbot UI. The app should feel like a mix of messenger, project workspace, and operator console.

### Style system
- Neutral base with strong information contrast
- Accent colors by state: active, running, waiting, failed
- Dense but calm spacing
- Rounded cards for identity objects like bots and references
- Monospace accents only for system-like metadata, not body copy

### Typography
- Primary: a modern grotesk or humanist sans
- Secondary: monospace for identifiers, timestamps, and status labels

### Motion
- Subtle status transitions
- Progressive reveal for new task updates
- No decorative chat-bubble animation

## 8. MVP Feature Set

### Must ship
- Authentication
- Home with recent topics, running tasks, and workspace-first onboarding
- Bots list
- Bot detail
- Create bot
- Topic creation
- Topic chat with persistent history
- Background task status in topic
- Basic delegation card rendering
- Basic references from summary snapshots or structured artifacts

### Can defer
- Full marketplace or discovery surface
- Dedicated activity page
- Ratings, comments, purchases
- Shared collaborative workspaces
- Rich file workflows
- Deep notification controls

## 9. Product Risks and Mitigations

### Risk: topic creation feels heavy
Mitigation: allow `Quick Topic` with only a title, then collect goal and constraints inline later.

### Risk: users do not understand why bots differ
Mitigation: every bot card should state specialty, ideal use cases, and delegation relationships.

### Risk: background execution feels fake or opaque
Mitigation: always show status, elapsed time, and latest update in human-readable language.

### Risk: advanced configuration scares new users
Mitigation: hide definition files behind advanced mode and lead with opinionated presets.

## 10. Recommended MVP Cut

If scope needs to tighten, ship these pages first:

1. Home
2. Bots
3. Bot Detail
4. Topic
5. Create Bot

This cut still validates the core thesis: create a specialist bot, open a topic, assign work, and watch it continue.

# Parallel IM Shell Wave Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Accelerate the next product wave by splitting the topic-first IM shell into parallel, low-conflict workstreams that can be implemented by multiple agents at once.

**Architecture:** Keep the current topic-first shell, shared presenter layer, and write-model structure. Parallelize only along seams that already exist: left-rail inbox behavior, center-thread interaction behavior, and shell responsiveness/navigation. Avoid schema rewrites unless a workstream is blocked without one.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Tailwind CSS v4, Clerk, Drizzle ORM, Postgres.

---

## Parallelization Rules

- Each worker owns a disjoint write set.
- Shared files are touched only by the integration owner unless explicitly assigned.
- Any schema change is a separate workstream and must not be bundled into UI-only work.
- Every workstream must finish with `npm run lint` and `npm run build`.

## Workstream A: Inbox Filtering And Search

**Why first:** The left rail now has lifecycle sections, but the search chrome is still decorative. This is a self-contained user-facing upgrade and a clean parallel slice.

**Owned files:**
- Modify: `src/components/topic-list-pane.tsx`
- Modify: `src/components/topic-inbox-shell.tsx`
- Modify: `src/lib/topic-shell.tsx` only if summary props need extension

**Target outcome:**
- Real search/filter input in the left rail
- Filtering within lifecycle sections
- Empty-state messaging when filters hide all topics
- Lightweight client-side interaction only; no server API required for v1

**Acceptance checks:**
- Search filters title, preview, and lead bot name
- Lifecycle sections remain visible only when they contain matches
- Selected topic remains navigable
- `npm run lint`
- `npm run build`

## Workstream B: Thread Interaction Polish

**Why first:** The center pane is now functional, but interaction affordances are still basic. This slice improves actionability without changing persistence.

**Owned files:**
- Modify: `src/components/topic-thread-pane.tsx`
- Modify: `src/components/router-topic-forms.tsx`
- Modify: `src/lib/topic-shell.tsx` only for thread-entry mapping

**Target outcome:**
- Cleaner approval blocks with stronger decision language
- Better timeline treatment for lifecycle/system updates
- More compact topic-brief editor reveal behavior

**Acceptance checks:**
- Waiting tasks remain actionable
- Context provenance and lifecycle updates read distinctly in-thread
- Header editor remains usable and visually subordinate to the main thread
- `npm run lint`
- `npm run build`

## Workstream C: Responsive Shell Behavior

**Why first:** The shell is visually stronger on desktop than on smaller widths. This is an isolated layout/system pass with high payoff.

**Owned files:**
- Modify: `src/components/topic-inbox-shell.tsx`
- Modify: `src/components/crew-shell.tsx`
- Modify: `src/components/topic-list-pane.tsx`
- Modify: `src/components/topic-artifacts-pane.tsx`

**Target outcome:**
- Better stacking and prioritization on tablet/mobile widths
- Cleaner right-rail collapse behavior
- Reduced “three panels squeezed together” effect below desktop

**Acceptance checks:**
- Main thread stays dominant on smaller widths
- Left rail and right rail still feel accessible, not broken
- No overflow regressions
- `npm run lint`
- `npm run build`

## Workstream D: Topic Lifecycle Visibility

**Why first:** Lifecycle controls now exist, but lifecycle consequences should be clearer in the inbox and thread. This is a read-model/UI pass that builds on the newly shipped lifecycle actions.

**Owned files:**
- Modify: `src/lib/data/read-models.ts`
- Modify: `src/lib/topic-shell.tsx`
- Modify: `src/components/topic-list-pane.tsx`
- Modify: `src/components/topic-thread-pane.tsx`

**Target outcome:**
- Stronger visual treatment for paused/completed/archive states
- Better lifecycle system-event copy in the thread
- Better left-rail counts and section descriptions

**Acceptance checks:**
- Paused vs completed topics are clearly distinguishable
- Lifecycle changes are understandable without reading raw status terms
- `npm run lint`
- `npm run build`

## Recommended Agent Layout

1. Agent A: Workstream A
2. Agent B: Workstream B
3. Agent C: Workstream C
4. Main rollout: Workstream D and integration review

This keeps write conflicts low:
- A mostly owns inbox filtering behavior
- B mostly owns thread/forms
- C mostly owns shell layout/chrome
- Main rollout owns shared semantic read-model polish and merges results

## Integration Order

1. Land Workstream D first if it needs read-model changes used by others.
2. Merge Workstream A next because it is UI-local and easy to verify.
3. Merge Workstream B after A because it changes the same user-facing shell but not the same files.
4. Merge Workstream C last because responsive polish is easier to validate once the content/UI shape has stabilized.

## Verification Pass

After all workstreams merge:

1. Run `npm run lint`
2. Run `npm run build`
3. Manually check:
   - `/`
   - `/topics/[topicId]`
   - a waiting task card with approval actions
   - a topic with attached context
   - a paused topic
   - a completed topic

## Commit Strategy

- One commit per workstream
- One final integration commit only if needed
- Push after each verified workstream to keep remote state current

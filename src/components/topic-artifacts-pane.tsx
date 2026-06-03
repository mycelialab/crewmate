import {
  addTopicRoutingAliasAction,
  decideTopicContextAction,
  inviteTopicParticipantAction,
  proposeTopicContextAction,
  removeTopicRoutingAliasAction,
  updateTopicParticipantAction,
} from "@/app/actions";
import Link from "next/link";
import { StatusPill } from "@/components/status-pill";
import type { TopicArtifacts } from "@/lib/data/read-models";
import type { TopicSummary } from "@/components/topic-list-pane";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-[18px] border border-[var(--border)] bg-[var(--panel)] px-3 py-2">
      <p className="eyebrow text-[11px] text-[var(--muted)]">{title}</p>
      {children}
    </section>
  );
}

function CollapsibleSection({
  title,
  summary,
  children,
  defaultOpen = false,
}: {
  title: string;
  summary: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className="rounded-[18px] border border-[var(--border)] bg-[var(--panel)] px-3 py-2">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
        <div>
          <p className="eyebrow text-[11px] text-[var(--muted)]">{title}</p>
          <p className="mt-1 text-[12px] leading-4 text-[var(--muted)]">{summary}</p>
        </div>
        <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          Open
        </span>
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

function formatAliasUsage(hitCount: number, lastUsedAt: Date | null) {
  const usageLabel = hitCount === 1 ? "Used once" : `Used ${hitCount} times`;

  if (!lastUsedAt) {
    return usageLabel;
  }

  return `${usageLabel} · Last updated ${lastUsedAt.toLocaleDateString()}`;
}

type TopicParticipant = TopicArtifacts["participants"][number];
type TopicContextEntry = TopicArtifacts["attachedContext"][number] & {
  status?: "pending" | "approved" | "rejected" | "accepted";
  proposalStatus?: "pending" | "approved" | "rejected" | "accepted";
  proposalNote?: string;
  proposalId?: string;
  sourceTopicTitle?: string;
  sourceTopicPreview?: string;
};

type ContextTopicChoice = Pick<TopicSummary, "id" | "title" | "leadBotName" | "preview">;

export function TopicArtifactsPane({
  artifacts,
  topicId,
  topicTitle,
  contextTopics,
}: {
  artifacts: TopicArtifacts;
  topicId?: string;
  topicTitle?: string;
  contextTopics?: ContextTopicChoice[];
}) {
  const contextEntries = artifacts.attachedContext as TopicContextEntry[];
  const pendingContextEntries = contextEntries.filter(isPendingContextEntry);
  const approvedContextEntries = contextEntries.filter((entry) => !isPendingContextEntry(entry));
  const attachableTopics = (contextTopics ?? []).filter((topic) => topic.id !== topicId);
  const activeParticipants = artifacts.participants.filter((participant) => participant.status === "active");
  const pendingParticipants = artifacts.participants.filter((participant) => participant.status === "pending");
  const idleParticipants = artifacts.participants.filter((participant) => participant.status === "idle");
  const activeHumans = activeParticipants.filter((participant) => participant.type === "human");
  const activeBots = activeParticipants.filter((participant) => participant.type === "bot");
  return (
    <div className="flex h-full flex-col gap-2">
      <Section title="Topic Radar">
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel-strong)] px-3 py-2.5">
          <p className="truncate text-sm font-semibold text-[var(--foreground)]">{topicTitle ?? "No active topic"}</p>
          <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">
            Route context and people in without leaving the thread.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <SummaryChip label="Participants" value={artifacts.participants.length} />
            <SummaryChip label="Artifacts" value={artifacts.taskCards.length} />
            <SummaryChip label="Context" value={contextEntries.length} />
          </div>
        </div>
      </Section>

      {topicId ? (
        <Section title="Routing Aliases">
          <div className="space-y-2">
            <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel-strong)] p-3">
              <p className="text-sm font-medium text-[var(--foreground)]">Friendly names for this topic</p>
              <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">
                These aliases are visible and editable. Raw Inbox routing memories stay internal.
              </p>
              <form action={addTopicRoutingAliasAction} className="mt-2.5 flex gap-2">
                <input type="hidden" name="topicId" value={topicId} />
                <input
                  name="alias"
                  placeholder="例如：onboarding 邀请流程"
                  className="min-w-0 flex-1 rounded-[14px] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)]"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[var(--accent)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-white"
                >
                  Add
                </button>
              </form>
            </div>

            {artifacts.routingAliases.length ? (
              <div className="space-y-2">
                {artifacts.routingAliases.map((alias) => (
                  <div key={alias.id} className="rounded-[16px] border border-[var(--border)] bg-[var(--background-strong)] px-3 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--foreground)]">{alias.label}</p>
                        <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{formatAliasUsage(alias.hitCount, alias.lastUsedAt)}</p>
                      </div>
                      <details className="shrink-0">
                        <summary className="cursor-pointer list-none rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-[11px] font-medium text-[var(--muted)] transition hover:bg-[var(--panel-strong)]">
                          Remove
                        </summary>
                        <div className="mt-2 w-[220px] rounded-[14px] border border-rose-400/30 bg-rose-400/10 p-3">
                          <p className="text-[11px] font-medium text-[var(--foreground)]">Remove this alias?</p>
                          <p className="mt-1 text-[11px] leading-4 text-[var(--muted)]">Inbox will stop using this phrase as a direct hint for the topic.</p>
                          <form action={removeTopicRoutingAliasAction} className="mt-2 flex justify-end">
                            <input type="hidden" name="aliasId" value={alias.id} />
                            <input type="hidden" name="topicId" value={topicId} />
                            <button
                              type="submit"
                              className="rounded-full border border-rose-400/30 bg-[var(--background-strong)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-400"
                            >
                              Confirm remove
                            </button>
                          </form>
                        </div>
                      </details>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--muted)]">No manual aliases yet.</p>
            )}
          </div>
        </Section>
      ) : null}

      {topicId ? (
        <CollapsibleSection
          title="Router Moves"
          summary={attachableTopics.length ? `${attachableTopics.length} recent topic${attachableTopics.length === 1 ? "" : "s"} available for context pull-in` : "No recent topics available yet"}
        >
          <div className="space-y-2.5">
            <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel-strong)] p-3">
              <p className="text-sm font-medium text-[var(--foreground)]">Pull from another topic</p>
              <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">
                Import prior context only when this thread needs it.
              </p>

              {attachableTopics.length ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {attachableTopics.slice(0, 3).map((topic) => (
                    <form key={`${topic.id}-quick`} action={proposeTopicContextAction}>
                      <input type="hidden" name="topicId" value={topicId} />
                      <input type="hidden" name="referenceTopicId" value={topic.id} />
                      <input type="hidden" name="note" value={`Router suggested context from "${topic.title}".`} />
                      <button
                        type="submit"
                        className="max-w-full rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--foreground)] transition hover:bg-[var(--panel)]"
                      >
                        <span className="block max-w-[11rem] truncate">Propose {topic.title}</span>
                      </button>
                    </form>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 text-[11px] text-[var(--muted)]">No other recent topics are available yet.</p>
              )}

              <details className="mt-2.5 rounded-[14px] border border-[var(--border)] bg-[var(--background)] px-2.5 py-2">
                <summary className="cursor-pointer list-none text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--muted)]">
                  Advanced proposal
                </summary>
                <form action={proposeTopicContextAction} className="mt-2.5 space-y-2">
                  <input type="hidden" name="topicId" value={topicId} />
                  <select
                    name="referenceTopicId"
                    defaultValue=""
                    className="w-full rounded-[14px] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none"
                  >
                    <option value="">Choose a previous topic</option>
                    {attachableTopics.map((topic) => (
                      <option key={topic.id} value={topic.id}>
                        {topic.title} · {topic.leadBotName}
                      </option>
                    ))}
                  </select>
                  <textarea
                    name="note"
                    rows={2}
                    placeholder="Why should this context be attached?"
                    className="w-full rounded-[14px] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)]"
                  />
                  <button
                    type="submit"
                    disabled={!attachableTopics.length}
                    className="w-full rounded-full border border-[var(--border)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Propose context
                  </button>
                </form>
              </details>
            </div>
          </div>
        </CollapsibleSection>
      ) : null}

      <CollapsibleSection
        title="People Here"
        summary={`${activeParticipants.length} active, ${pendingParticipants.length} pending, ${idleParticipants.length} standing by`}
      >
          <div className="space-y-3">
          {topicId ? (
            <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel-strong)] p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[var(--foreground)]">People in this thread</p>
                  <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">
                    Keep collaborators close without turning the sidebar into a control panel.
                  </p>
                </div>
                <SummaryChip label="Here now" value={activeParticipants.length} />
              </div>
              <details className="mt-2.5 rounded-[14px] border border-[var(--border)] bg-[var(--background)] px-2.5 py-2">
                <summary className="cursor-pointer list-none text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--muted)]">
                  Invite people
                </summary>
                <form action={inviteTopicParticipantAction} className="mt-2.5 space-y-2">
                  <input type="hidden" name="topicId" value={topicId} />
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_auto]">
                    <input
                      name="email"
                      placeholder="casey@company.com"
                      className="w-full rounded-[14px] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)]"
                    />
                    <input
                      name="name"
                      placeholder="Name (optional)"
                      className="w-full rounded-[14px] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)]"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-[var(--accent)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-white sm:shrink-0"
                    >
                      Invite
                    </button>
                  </div>
                </form>
              </details>
            </div>
          ) : (
            <div className="rounded-[16px] border border-dashed border-[var(--border)] bg-[var(--panel)] px-3 py-3">
              <p className="text-sm font-medium text-[var(--foreground)]">Invite a person</p>
              <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">Pick a topic first, then bring people into the thread.</p>
            </div>
          )}

          {pendingParticipants.length ? (
            <ParticipantCluster title="Pending invites" count={pendingParticipants.length}>
              <div className="space-y-2">
                {pendingParticipants.map((participant) => (
                  <ParticipantRow
                    key={participant.id}
                    topicId={topicId}
                    participant={participant}
                    tone="pending"
                    detail={participant.type === "human" ? "Awaiting response" : "Waiting to join"}
                    statusLabel="Pending"
                  />
                ))}
              </div>
            </ParticipantCluster>
          ) : null}

          {activeHumans.length || activeBots.length ? (
            <ParticipantCluster title="Here now" count={activeHumans.length + activeBots.length}>
              <div className="space-y-2">
                {activeHumans.map((participant) => (
                  <ParticipantRow
                    key={participant.id}
                    topicId={topicId}
                    participant={participant}
                    tone="active"
                    detail={participant.role === "host" ? "You are hosting this topic" : "Connected to this topic"}
                    statusLabel={participant.role === "host" ? "Host" : "Active"}
                  />
                ))}
                {activeBots.map((participant) => (
                  <ParticipantRow
                    key={participant.id}
                    topicId={topicId}
                    participant={participant}
                    tone="bot"
                    detail="Router-led participant"
                    statusLabel={participant.role === "lead" ? "Router" : "Bot"}
                  />
                ))}
              </div>
            </ParticipantCluster>
          ) : null}

          {idleParticipants.length ? (
            <ParticipantCluster title="Standing by" count={idleParticipants.length}>
              <div className="space-y-2">
                {idleParticipants.map((participant) => (
                  <ParticipantRow
                    key={participant.id}
                    topicId={topicId}
                    participant={participant}
                    tone="idle"
                    detail={participant.type === "bot" ? "Available when needed" : "Not active right now"}
                    statusLabel="Idle"
                  />
                ))}
              </div>
            </ParticipantCluster>
          ) : null}

          {!artifacts.participants.length ? <p className="text-sm text-[var(--muted)]">Only you and the router bot right now.</p> : null}
          </div>
      </CollapsibleSection>

      <Section title="Tasks">
        {artifacts.taskCards.length ? (
          <div className="space-y-2">
            {artifacts.taskCards.map((card) => (
              <div
                key={card.id}
                className="rounded-[16px] border border-[var(--border)] bg-[var(--panel-strong)] p-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <Link href={`/tasks/${card.id}`} className="text-sm font-medium text-[var(--foreground)] transition hover:text-[var(--accent)]">
                    {card.title}
                  </Link>
                  <StatusPill status={card.status} />
                </div>
                <p className="mt-1 text-[12px] leading-5 text-[var(--muted)]">{card.summary}</p>
                <div className="mt-1 flex items-center justify-between gap-3">
                  {card.updatedLabel ? <p className="text-[11px] text-[var(--muted)]">{card.updatedLabel}</p> : <span />}
                  <Link
                    href={`/tasks/${card.id}`}
                    className="rounded-full border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)] transition hover:bg-[var(--accent)]/20"
                  >
                    Open task
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">No active tasks.</p>
        )}
      </Section>

      <CollapsibleSection
        title="Attached Context"
        summary={contextEntries.length ? `${contextEntries.length} attached item${contextEntries.length === 1 ? "" : "s"}` : "No context attached yet"}
        defaultOpen={pendingContextEntries.length > 0}
      >
        <div className="space-y-3">
          {pendingContextEntries.length ? (
            <ContextCluster
              title="Pending proposals"
              description="Context waiting for a decision before it is folded into the thread."
              count={pendingContextEntries.length}
            >
              <div className="space-y-2">
                {pendingContextEntries.map((context) => (
                  <ContextCard key={context.id} context={context} variant="pending" topicId={topicId} />
                ))}
              </div>
            </ContextCluster>
          ) : null}

          {approvedContextEntries.length ? (
            <ContextCluster
              title="Approved context"
              description="Context already accepted into the topic timeline."
              count={approvedContextEntries.length}
            >
              <div className="space-y-2">
                {approvedContextEntries.map((context) => (
                  <ContextCard key={context.id} context={context} variant="approved" topicId={topicId} />
                ))}
              </div>
            </ContextCluster>
          ) : null}

          {!contextEntries.length ? <p className="text-sm text-[var(--muted)]">No context attached.</p> : null}
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="References"
        summary={artifacts.references.length ? `${artifacts.references.length} saved reference${artifacts.references.length === 1 ? "" : "s"}` : "No references saved yet"}
      >
        {artifacts.references.length ? (
          <div className="space-y-2">
            {artifacts.references.map((reference) => (
              <div
                key={reference}
                className="rounded-[18px] border border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--foreground)]"
              >
                {reference}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">No references saved yet.</p>
        )}
      </CollapsibleSection>

      <CollapsibleSection
        title="Files"
        summary={artifacts.files.length ? `${artifacts.files.length} attached file${artifacts.files.length === 1 ? "" : "s"}` : "No files attached yet"}
      >
        {artifacts.files.length ? (
          <div className="space-y-2">
            {artifacts.files.map((file) => (
              <div key={file} className="rounded-[18px] border border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--foreground)]">
                {file}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">No files attached yet.</p>
        )}
      </CollapsibleSection>
    </div>
  );
}

function SummaryChip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2.5 py-1">
      <span className="text-[10px] uppercase tracking-[0.18em] text-[var(--muted)]">{label}</span>
      <span className="ml-1.5 text-[13px] font-semibold text-[var(--foreground)]">{value}</span>
    </div>
  );
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function getPresenceTone(status: TopicArtifacts["participants"][number]["status"]) {
  if (status === "active") {
    return "bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.85)]";
  }

  if (status === "pending") {
    return "bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.65)]";
  }

  return "bg-[var(--muted)]";
}

function isPendingContextEntry(context: TopicContextEntry) {
  const status = context.status ?? context.proposalStatus;
  return status === "pending";
}

function ParticipantCluster({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel-strong)] p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[var(--foreground)]">{title}</p>
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            {title === "Pending invites"
              ? "Waiting on people to join this thread."
              : title === "Standing by"
                ? "Available, but not currently active."
                : "People and bots currently present in this topic."}
          </p>
        </div>
        <SummaryChip label={title} value={count} />
      </div>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

function ParticipantRow({
  topicId,
  participant,
  tone,
  detail,
  statusLabel,
}: {
  topicId?: string;
  participant: TopicParticipant;
  tone: "active" | "pending" | "bot" | "idle";
  detail: string;
  statusLabel: string;
}) {
  const canManage = Boolean(topicId) && participant.type === "human" && participant.role !== "host" && participant.status !== "pending";

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-[16px] border px-3 py-2.5 ${
        tone === "pending"
          ? "border-amber-400/30 bg-amber-400/10"
          : tone === "bot"
            ? "border-[var(--accent)]/30 bg-[var(--accent-soft)]"
            : tone === "active"
              ? "border-emerald-400/30 bg-emerald-400/10"
              : "border-[var(--border)] bg-[var(--background-strong)]"
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-semibold ${
            tone === "pending"
              ? "border-amber-400/30 bg-amber-400/10 text-amber-400"
              : tone === "bot"
                ? "border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]"
                : tone === "active"
                  ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-400"
                  : "border-[var(--border)] bg-[var(--background-strong)] text-[var(--muted)]"
          }`}
        >
          {getInitials(participant.name)}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-medium text-[var(--foreground)]">{participant.name}</p>
            <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
              {participant.type}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">
            {formatParticipantRole(participant.role)} · {detail}
          </p>
          {canManage ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <ParticipantActionButton
                topicId={topicId!}
                participantId={participant.id}
                role={participant.role === "observer" ? "collaborator" : "observer"}
                status={participant.status === "idle" ? "idle" : "active"}
                label={participant.role === "observer" ? "Make participant" : "Observe"}
              />
              <ParticipantActionButton
                topicId={topicId!}
                participantId={participant.id}
                role={participant.role === "observer" ? "observer" : "collaborator"}
                status={participant.status === "idle" ? "active" : "idle"}
                label={participant.status === "idle" ? "Bring in" : "Stand by"}
              />
            </div>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${getPresenceTone(participant.status)}`} />
        <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          {statusLabel}
        </span>
      </div>
    </div>
  );
}

function ParticipantActionButton({
  topicId,
  participantId,
  role,
  status,
  label,
}: {
  topicId: string;
  participantId: string;
  role: "collaborator" | "observer";
  status: "active" | "idle";
  label: string;
}) {
  return (
    <form action={updateTopicParticipantAction}>
      <input type="hidden" name="topicId" value={topicId} />
      <input type="hidden" name="participantId" value={participantId} />
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="status" value={status} />
      <button
        type="submit"
        className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)] transition hover:bg-[var(--panel)]"
      >
        {label}
      </button>
    </form>
  );
}

function formatParticipantRole(role: TopicParticipant["role"]) {
  if (role === "observer") {
    return "observer";
  }

  if (role === "lead") {
    return "lead";
  }

  return role;
}

function ContextCluster({
  title,
  description,
  count,
  children,
}: {
  title: string;
  description: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel-strong)] p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[var(--foreground)]">{title}</p>
          <p className="mt-1 text-[11px] text-[var(--muted)]">{description}</p>
        </div>
        <SummaryChip label={title} value={count} />
      </div>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

function ContextCard({
  context,
  variant,
  topicId,
}: {
  context: TopicContextEntry;
  variant: "pending" | "approved";
  topicId?: string;
}) {
  const statusLabel = getContextStatusLabel(context, variant);
  const accentClass =
    variant === "pending"
      ? "border-amber-400/30 bg-amber-400/10"
      : "border-[var(--accent)]/30 bg-[var(--accent-soft)]";

  return (
    <div className={`rounded-[16px] border px-3 py-2.5 text-sm ${accentClass}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-[var(--foreground)]">{context.label}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--muted)]">{getContextSourceLine(context)}</p>
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] ${
            variant === "pending"
              ? "border-amber-400/30 bg-amber-400/10 text-amber-400"
              : "border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]"
          }`}
        >
          {statusLabel}
        </span>
      </div>
      {context.proposalNote ? <p className="mt-2 text-xs text-[var(--muted)]">{context.proposalNote}</p> : null}
      {context.note ? <p className="mt-2 text-xs text-[var(--muted)]">{context.note}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {context.sourceTopicId ? (
          <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)]">
            Topic {context.sourceTopicId.slice(0, 8)}
          </span>
        ) : null}
        {context.sourceTopicTitle ? (
          <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)]">
            {context.sourceTopicTitle}
          </span>
        ) : null}
        {context.proposalId ? (
          <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)]">
            Proposal {context.proposalId.slice(0, 8)}
          </span>
        ) : null}
        {variant === "pending" && topicId ? (
          <>
            <form action={decideTopicContextAction}>
              <input type="hidden" name="topicId" value={topicId} />
              <input type="hidden" name="contextId" value={context.id} />
              <input type="hidden" name="decision" value="approve" />
              <button
                type="submit"
                className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400 transition hover:bg-emerald-400/20"
              >
                Approve
              </button>
            </form>
            <form action={decideTopicContextAction}>
              <input type="hidden" name="topicId" value={topicId} />
              <input type="hidden" name="contextId" value={context.id} />
              <input type="hidden" name="decision" value="reject" />
              <button
                type="submit"
                className="rounded-full border border-rose-400/30 bg-rose-400/10 px-2.5 py-1 text-[11px] font-medium text-rose-400 transition hover:bg-rose-400/20"
              >
                Reject
              </button>
            </form>
          </>
        ) : null}
      </div>
    </div>
  );
}

function getContextStatusLabel(context: TopicContextEntry, variant: "pending" | "approved") {
  const status = context.status ?? context.proposalStatus;

  if (status === "rejected") {
    return "Rejected";
  }

  if (status === "accepted" || status === "approved" || variant === "approved") {
    return "Approved";
  }

  return "Pending";
}

function getContextSourceLine(context: TopicContextEntry) {
  if (context.sourceTopicTitle) {
    return `From ${context.sourceTopicTitle}`;
  }

  if (context.sourceTopicId) {
    return `Topic ${context.sourceTopicId.slice(0, 8)}`;
  }

  return "Router-proposed context";
}

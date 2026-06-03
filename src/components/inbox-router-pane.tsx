import { confirmInboxTopicRouteAction, createInboxTopicAction, routeInboxMessageAction } from "@/app/actions";
import {
  InboxRoutingDraftField,
  InboxRoutingSubmitRow,
  PendingFormButton,
} from "@/components/inbox-routing-form-controls";
import type { TopicSummary } from "@/components/topic-list-pane";

type CandidateExplanation = {
  topicId: string;
  matchedAlias?: string;
  exactTitleHit?: boolean;
};

export function InboxRouterPane({
  initialText,
  routeReason,
  candidateTopics = [],
  candidateExplanations = [],
  suggestedTitle,
}: {
  initialText?: string;
  routeReason?: string;
  candidateTopics?: TopicSummary[];
  candidateExplanations?: CandidateExplanation[];
  suggestedTitle?: string;
}) {
  const candidateExplanationMap = new Map(candidateExplanations.map((candidate) => [candidate.topicId, candidate]));

  return (
    <div className="flex h-full min-h-[52svh] items-center justify-center xl:min-h-[560px]">
      <form
        action={routeInboxMessageAction}
        className="panel-strong w-full max-w-3xl rounded-[28px] px-6 py-7"
      >
        <div className="mx-auto max-w-2xl text-center">
          <span className="rounded-full border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
            Inbox
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-[2rem]">
            Start here, then let Crewmate route the work.
          </h1>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)] sm:text-[15px]">
            Describe the task in plain language. Crewmate checks whether it belongs in an existing topic and jumps there
            automatically, or opens a new topic when nothing matches.
          </p>
        </div>

        <div className="mt-6 rounded-[24px] border border-[var(--border)] bg-[var(--background-strong)] p-3 sm:p-4">
          <InboxRoutingDraftField
            id="inbox-routing-draft"
            defaultValue={initialText}
            placeholder="例如：给支付项目加一个深色模式设置；或者继续上周那个 onboarding topic，把邀请流程补完整。"
          />
          {candidateTopics.length ? (
            <div className="mt-3 rounded-[18px] border border-[var(--accent)]/20 bg-[var(--accent-soft)] px-3.5 py-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--foreground)]">You can edit the request and reroute</p>
                  <p className="mt-1 text-[12px] leading-5 text-[var(--muted)]">
                    If the choices below feel close but not quite right, tighten the wording here and send again.
                  </p>
                </div>
                <a
                  href="#inbox-routing-draft"
                  className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--foreground)] transition hover:bg-[var(--panel-strong)]"
                >
                  Edit request
                </a>
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[var(--muted)]">
                <span className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1">Step 1 · revise the request above</span>
                <span className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1">Step 2 · send again or choose a thread below</span>
              </div>
            </div>
          ) : null}
          <InboxRoutingSubmitRow />
        </div>

        {candidateTopics.length ? (
          <div className="mt-4 rounded-[24px] border border-[var(--border)] bg-[var(--panel)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[var(--foreground)]">Choose where to continue</p>
                <p className="mt-1 max-w-2xl text-[13px] leading-5 text-[var(--muted)]">
                  {routeReason || "More than one existing topic looks relevant. Pick one thread to continue, edit the request above, or start a fresh topic."}
                </p>
              </div>
              <div className="rounded-[16px] border border-[var(--border)] bg-[var(--background-strong)] px-3 py-2 text-[11px] leading-5 text-[var(--muted)]">
                Editing the request above is the fastest way to reroute if the current choices feel off.
              </div>
            </div>
            <div className="mt-3 space-y-2.5">
              {candidateTopics.map((topic) => {
                const explanation = candidateExplanationMap.get(topic.id);

                return (
                  <form
                    key={topic.id}
                    action={confirmInboxTopicRouteAction}
                    className="rounded-[20px] border border-[var(--border)] bg-[var(--panel)] p-3.5 transition hover:border-[var(--accent)]/30 hover:bg-[var(--panel-strong)]"
                  >
                    <input type="hidden" name="topicId" value={topic.id} />
                    <input type="hidden" name="text" value={initialText ?? ""} />
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                            Existing topic
                          </span>
                          <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
                            {topic.leadBotName}
                          </span>
                          <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
                            {topic.lastActivityLabel}
                          </span>
                        </div>
                        <p className="mt-2 truncate text-sm font-semibold text-[var(--foreground)]">{topic.title}</p>
                        <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-[var(--muted)]">{topic.preview}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {renderMatchReason(explanation)}
                        </div>
                        {explanation?.matchedAlias ? (
                          <p className="mt-2 text-[11px] leading-4 text-[var(--muted)]">Matched using &ldquo;{explanation.matchedAlias}&rdquo;.</p>
                        ) : (
                          <p className="mt-2 text-[11px] leading-4 text-[var(--muted)]">Crewmate can continue here without opening a separate topic.</p>
                        )}
                      </div>
                      <PendingFormButton
                        idleLabel="Continue in thread"
                        pendingLabel="Routing…"
                        className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--foreground)] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--background-strong)] disabled:cursor-wait disabled:opacity-80"
                      />
                    </div>
                  </form>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[var(--border)] bg-[var(--background-strong)] px-3.5 py-3">
              <div>
                <p className="text-sm font-medium text-[var(--foreground)]">None of these?</p>
                <p className="mt-1 text-[12px] leading-5 text-[var(--muted)]">You can revise the request above or explicitly start a separate topic.</p>
              </div>
              <form action={createInboxTopicAction} className="flex justify-end">
                <input type="hidden" name="text" value={initialText ?? ""} />
                <input type="hidden" name="title" value={suggestedTitle ?? "New topic"} />
                <PendingFormButton
                  idleLabel="Start separate topic"
                  pendingLabel="Starting…"
                  className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--foreground)] disabled:cursor-wait disabled:opacity-80"
                />
              </form>
            </div>
          </div>
        ) : null}
      </form>
    </div>
  );
}

export function InboxSidebarPane({ routeReason }: { routeReason?: string }) {
  return (
    <div className="flex h-full flex-col gap-2.5">
      {routeReason ? (
        <SidebarSection title="Needs Confirmation">
          <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel)] p-3">
            <p className="text-sm font-medium text-[var(--foreground)]">Why Crewmate paused</p>
            <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{routeReason}</p>
          </div>
        </SidebarSection>
      ) : null}

      <SidebarSection title="What Inbox Does">
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel)] p-3">
          <p className="text-sm font-medium text-[var(--foreground)]">One place to start every request</p>
          <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">
            You no longer need to decide first whether to search, reopen, or create a topic.
          </p>
        </div>
      </SidebarSection>

      <SidebarSection title="Routing Rules">
        <div className="space-y-2">
          <SidebarBullet title="Hit existing topic" body="Crewmate routes your message into the matching thread and jumps there." />
          <SidebarBullet title="Miss everything" body="Crewmate opens a new topic with the router bot and starts from scratch." />
          <SidebarBullet title="Context stays isolated" body="Once routed, work continues inside the chosen topic timeline." />
        </div>
      </SidebarSection>

      <SidebarSection title="Good Prompts">
        <div className="space-y-2">
          <PromptExample text="给 onboarding topic 补一下邀请回收逻辑。" />
          <PromptExample text="继续上次的 billing 项目，把深色模式做完。" />
          <PromptExample text="新开一个 topic，设计 VPS handoff 的部署检查表。" />
        </div>
      </SidebarSection>
    </div>
  );
}

function SidebarSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5 rounded-[20px] border border-[var(--border)] bg-[var(--panel)] px-3 py-2.5">
      <p className="eyebrow text-[11px] text-[var(--muted)]">{title}</p>
      {children}
    </section>
  );
}

function SidebarBullet({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel-strong)] p-3">
      <p className="text-sm font-medium text-[var(--foreground)]">{title}</p>
      <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{body}</p>
    </div>
  );
}

function PromptExample({ text }: { text: string }) {
  return (
    <div className="rounded-[16px] border border-[var(--border)] bg-[var(--background-strong)] px-3 py-2.5 text-[13px] leading-5 text-[var(--muted)]">
      {text}
    </div>
  );
}

function renderMatchReason(explanation?: CandidateExplanation) {
  const badges: React.ReactNode[] = [];

  if (explanation?.exactTitleHit) {
    badges.push(
      <span
        key="title"
        className="rounded-full border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]"
      >
        Strong title match
      </span>,
    );
  }

  if (explanation?.matchedAlias) {
    badges.push(
      <span
        key="phrase"
        className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)]"
      >
        Matched a saved phrase
      </span>,
    );
  }

  if (!badges.length) {
    badges.push(
      <span
        key="semantic"
        className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)]"
      >
        Closest semantic fit
      </span>,
    );
  }

  return badges;
}

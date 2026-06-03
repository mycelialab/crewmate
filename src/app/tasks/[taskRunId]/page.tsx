import Link from "next/link";
import { notFound } from "next/navigation";
import { decideTaskRunAction, retryTaskRunAction } from "@/app/actions";
import { PageFrame } from "@/components/page-frame";
import { StatusPill } from "@/components/status-pill";
import { getViewerActor, requireWorkspaceAccess } from "@/lib/auth/guards";
import { getTaskRunDetailReadModel } from "@/lib/data/read-models";

export default async function TaskRunDetailPage({
  params,
}: {
  params: Promise<{ taskRunId: string }>;
}) {
  const { taskRunId } = await params;
  await requireWorkspaceAccess();
  const actor = await getViewerActor();
  const detail = await getTaskRunDetailReadModel(taskRunId, actor);

  if (!detail) {
    notFound();
  }

  const { task } = detail;

  return (
    <PageFrame
      eyebrow="Task Run"
      title={task.title}
      description="A unified view of task status, recent runtime events, and the actions needed to keep work moving."
      actions={
        <>
          {task.topicId ? (
            <Link
              href={`/topics/${task.topicId}`}
              className="rounded-full border border-[var(--border)] bg-white/70 px-4 py-2 text-sm font-medium"
            >
              Open Topic
            </Link>
          ) : null}
          {task.topicId && task.initiatingMessageId ? (
            <Link
              href={`/topics/${task.topicId}#message-${task.initiatingMessageId}`}
              className="rounded-full border border-[var(--border)] bg-white/70 px-4 py-2 text-sm font-medium"
            >
              Open Trigger Message
            </Link>
          ) : null}
          <Link
            href="/activity/logs"
            className="rounded-full border border-[var(--border)] bg-white/70 px-4 py-2 text-sm font-medium"
          >
            View Audit Log
          </Link>
        </>
      }
    >
      <section className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_360px]">
        <div className="space-y-4">
          <section className="panel rounded-[28px] px-6 py-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
                  <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
                    {task.sourceBotName}
                    {task.targetBotName ? ` → ${task.targetBotName}` : ""}
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
                    {task.runtimeMode}
                  </span>
                  {task.providerSource || task.providerApi || task.model ? (
                    <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
                      {[task.providerSource, task.providerApi, task.model].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 text-sm text-muted">{task.update}</p>
              </div>
              <StatusPill status={task.status} />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Topic" value={task.topicTitle} helper={task.leadBotName} />
              <StatCard label="Elapsed" value={task.elapsed} helper={task.startedAt ? "since start" : "awaiting first heartbeat"} />
              <StatCard label="Tool events" value={`${task.toolEventCount}`} helper={`${task.toolFailureCount} failures`} />
              <StatCard
                label="Last heartbeat"
                value={task.lastHeartbeatAt ? "Seen" : "Pending"}
                helper={task.lastHeartbeatAt ? formatDateLabel(task.lastHeartbeatAt) : "No heartbeat yet"}
              />
            </div>

            {task.summary ? (
              <div className="mt-4 rounded-[22px] border border-[var(--border)] bg-[var(--background-strong)] p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Working Summary</p>
                <p className="mt-2 text-sm leading-6 text-[var(--foreground)]">{task.summary}</p>
              </div>
            ) : null}

            {task.failureSummary || task.errorMessage ? (
              <div className="mt-4 rounded-[22px] border border-rose-300/20 bg-rose-300/10 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-rose-900/70">Failure Context</p>
                <p className="mt-2 text-sm leading-6 text-rose-950/85">{task.failureSummary || task.errorMessage}</p>
              </div>
            ) : null}
          </section>

          <section className="panel rounded-[28px] px-6 py-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Runtime Timeline</p>
                <h3 className="mt-1 text-xl font-semibold tracking-tight">Recent task events</h3>
              </div>
              <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1 text-xs font-medium text-muted">
                {task.events.length} events
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {task.events.length ? (
                task.events.map((event) => (
                  <div key={event.id} className="rounded-[22px] border border-[var(--border)] bg-[var(--background-strong)] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-[var(--border)] bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--foreground)]">
                            {event.isToolEvent ? "Tool" : "Runtime"}
                          </span>
                          <span className="text-xs font-medium text-muted">{event.type}</span>
                        </div>
                        <p className="mt-2 text-sm leading-6 text-[var(--foreground)]">{event.summary}</p>
                        {event.argumentSummary ? (
                          <p className="mt-2 text-xs leading-5 text-muted">
                            <span className="font-medium text-[var(--foreground)]">Args:</span> {event.argumentSummary}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-right text-xs text-muted">
                        <p>{event.createdAt}</p>
                        {event.createdAtExact ? <p className="mt-1">{event.createdAtExact}</p> : null}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-[22px] border border-[var(--border)] bg-[var(--background-strong)] p-4 text-sm text-muted">
                  No runtime events yet for this task.
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="panel rounded-[28px] px-5 py-5">
            <p className="eyebrow">Actions</p>
            <h3 className="mt-1 text-xl font-semibold tracking-tight">Keep this task moving</h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Use this panel for the decision points that are currently split between the topic thread and the audit log.
            </p>

            <div className="mt-4 space-y-3">
              {task.canDecide ? (
                <div className="rounded-[22px] border border-amber-300/20 bg-amber-300/10 p-4">
                  <p className="text-sm font-medium text-[var(--foreground)]">Waiting for your decision</p>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    Approve if the task is on track, or send it back if it needs another pass.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <form action={decideTaskRunAction}>
                      <input type="hidden" name="taskRunId" value={task.id} />
                      <input type="hidden" name="decision" value="approve" />
                      <button className="rounded-full bg-emerald-300 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-black shadow-[0_10px_24px_rgba(16,185,129,0.22)]">
                        Approve task
                      </button>
                    </form>
                    <form action={decideTaskRunAction}>
                      <input type="hidden" name="taskRunId" value={task.id} />
                      <input type="hidden" name="decision" value="reject" />
                      <button className="rounded-full border border-rose-300/20 bg-rose-300/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-rose-700">
                        Send back
                      </button>
                    </form>
                  </div>
                </div>
              ) : null}

              {task.canRetry ? (
                <div className="rounded-[22px] border border-[var(--border)] bg-[var(--background-strong)] p-4">
                  <p className="text-sm font-medium text-[var(--foreground)]">Retry from the same topic context</p>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    This requeues the run from its initiating message without losing the original topic trail.
                  </p>
                  <form action={retryTaskRunAction} className="mt-3">
                    <input type="hidden" name="taskRunId" value={task.id} />
                    <button className="rounded-full border border-[var(--border)] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--foreground)]">
                      Retry task
                    </button>
                  </form>
                </div>
              ) : null}

              {!task.canDecide && !task.canRetry ? (
                <div className="rounded-[22px] border border-[var(--border)] bg-[var(--background-strong)] p-4 text-sm text-muted">
                  No direct action is needed right now. Follow the runtime timeline or jump back to the topic thread for more context.
                </div>
              ) : null}
            </div>
          </section>

          <section className="panel rounded-[28px] px-5 py-5">
            <p className="eyebrow">Context</p>
            <h3 className="mt-1 text-xl font-semibold tracking-tight">Where this task belongs</h3>
            <div className="mt-4 space-y-3 text-sm text-muted">
              <div className="rounded-[22px] border border-[var(--border)] bg-[var(--background-strong)] p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Topic</p>
                <p className="mt-2 font-medium text-[var(--foreground)]">{task.topicTitle}</p>
                <p className="mt-1 text-xs leading-5">Lead bot: {task.leadBotName}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {task.topicId ? (
                    <Link href={`/topics/${task.topicId}`} className="inline-flex rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--foreground)]">
                      Open thread
                    </Link>
                  ) : null}
                  {task.topicId && task.initiatingMessageId ? (
                    <Link
                      href={`/topics/${task.topicId}#message-${task.initiatingMessageId}`}
                      className="inline-flex rounded-full border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)]"
                    >
                      Jump to trigger
                    </Link>
                  ) : null}
                </div>
              </div>

              <div className="rounded-[22px] border border-[var(--border)] bg-[var(--background-strong)] p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Tools touched</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {task.toolNames.length ? (
                    task.toolNames.map((tool) => (
                      <span key={tool} className="rounded-full border border-[var(--border)] bg-white px-3 py-1 text-xs font-medium text-[var(--foreground)]">
                        {tool}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-muted">No tool calls recorded yet.</span>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      </section>
    </PageFrame>
  );
}

function StatCard({ label, value, helper }: { label: string; value: string; helper?: string | null }) {
  return (
    <div className="rounded-[22px] border border-[var(--border)] bg-[var(--background-strong)] p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="mt-2 text-sm font-medium text-[var(--foreground)]">{value}</p>
      {helper ? <p className="mt-1 text-xs leading-5 text-muted">{helper}</p> : null}
    </div>
  );
}

function formatDateLabel(date: Date) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

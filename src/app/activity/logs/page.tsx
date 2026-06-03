import { retryTaskRunAction } from "@/app/actions";
import Link from "next/link";
import { PageFrame } from "@/components/page-frame";
import { StatusPill } from "@/components/status-pill";
import { getViewerActor, requireWorkspaceAccess } from "@/lib/auth/guards";
import { getActivityReadModel } from "@/lib/data/read-models";

export default async function ActivityLogsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    tool?: string;
    failures?: string;
  }>;
}) {
  const params = await searchParams;
  await requireWorkspaceAccess();
  const actor = await getViewerActor();
  const { tasks, source } = await getActivityReadModel(actor, {
    query: params.q,
    status: params.status,
    tool: params.tool,
    failuresOnly: params.failures === "1",
  });

  const toolOptions = [...new Set(tasks.flatMap((task) => task.toolNames ?? []))].sort();

  return (
    <PageFrame
      eyebrow="Execution Logs"
      title="Search the router’s runtime activity"
      description="A searchable audit trail for tool calls, task runs, and failure signals coming from any topic."
      actions={<Link href="/activity" className="rounded-full border border-[var(--border)] bg-white/70 px-4 py-2 text-sm font-medium">Back To Activity</Link>}
    >
      <section className="panel rounded-[28px] px-6 py-6">
        <form className="grid gap-3 md:grid-cols-[minmax(0,2fr)_160px_180px_auto_auto]">
          <input
            type="text"
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Search title, update, tool, or event summary"
            className="rounded-2xl border border-[var(--border)] bg-[var(--background-strong)] px-4 py-3 text-sm outline-none"
          />
          <select
            name="status"
            defaultValue={params.status ?? "all"}
            className="rounded-2xl border border-[var(--border)] bg-[var(--background-strong)] px-4 py-3 text-sm outline-none"
          >
            <option value="all">All statuses</option>
            <option value="running">Running</option>
            <option value="waiting">Waiting</option>
            <option value="done">Done</option>
            <option value="failed">Failed</option>
          </select>
          <select
            name="tool"
            defaultValue={params.tool ?? "all"}
            className="rounded-2xl border border-[var(--border)] bg-[var(--background-strong)] px-4 py-3 text-sm outline-none"
          >
            <option value="all">All tools</option>
            {toolOptions.map((tool) => (
              <option key={tool} value={tool}>
                {tool}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--background-strong)] px-4 py-3 text-sm">
            <input type="checkbox" name="failures" value="1" defaultChecked={params.failures === "1"} />
            Failures only
          </label>
          <button className="rounded-full bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background-strong)]">
            Search
          </button>
        </form>

        <div className="mt-4 text-sm text-muted">Source: {source}. Showing {tasks.length} task run(s).</div>

        <div className="mt-5 space-y-3">
          {tasks.length ? (
            tasks.map((task) => (
              <div
                key={task.id}
                className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link
                      href={`/tasks/${task.id}`}
                      className="font-medium transition hover:text-[var(--accent)]"
                    >
                      {task.title}
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs font-medium text-muted">
                      {task.providerSource || task.providerApi || task.model ? (
                        <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
                          {[task.providerSource, task.providerApi, task.model].filter(Boolean).join(" · ")}
                        </span>
                      ) : null}
                      {task.failureKind ? (
                        <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
                          Failure: {task.failureKind}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={task.status} />
                    {task.canRetry ? (
                      <form action={retryTaskRunAction}>
                        <input type="hidden" name="taskRunId" value={task.id} />
                        <button className="rounded-full border border-[var(--border)] bg-white px-3 py-1 text-xs font-medium transition hover:bg-[var(--background-strong)]">
                          Retry
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>
                <p className="mt-2 text-sm text-muted">{task.update}</p>
                {task.failureSummary ? (
                  <p className="mt-2 text-sm text-muted">
                    <span className="font-medium text-[var(--foreground)]">Failure detail:</span>{" "}
                    {task.failureSummary}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-muted">
                  <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
                    {task.toolEventCount} tool events
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
                    {task.toolFailureCount} tool failures
                  </span>
                  {task.toolNames.map((tool) => (
                    <span
                      key={tool}
                      className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
                {task.events.length ? (
                  <div className="mt-4 space-y-2 rounded-[20px] border border-[var(--border)] bg-[var(--background-strong)] p-3">
                    {task.events.map((event) => (
                      <div key={event.id} className="flex flex-wrap items-start justify-between gap-2 text-xs">
                        <div className="max-w-[48rem]">
                          <p className="font-medium text-[var(--foreground)]">
                            {event.isToolEvent ? "Tool" : "Runtime"} · {event.type}
                          </p>
                          <p className="mt-1 text-muted">{event.summary}</p>
                          {event.argumentSummary ? (
                            <p className="mt-1 text-muted">
                              <span className="font-medium text-[var(--foreground)]">Args:</span>{" "}
                              {event.argumentSummary}
                            </p>
                          ) : null}
                        </div>
                        <span className="text-muted">{event.createdAt}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          ) : (
            <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-6 text-sm text-muted">
              No task runs matched the current filters.
            </div>
          )}
        </div>
      </section>
    </PageFrame>
  );
}

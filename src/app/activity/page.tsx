import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { PageFrame } from "@/components/page-frame";
import { StatusPill } from "@/components/status-pill";
import { getViewerActor, requireWorkspaceAccess } from "@/lib/auth/guards";
import { getActivityReadModel, listBotsReadModel } from "@/lib/data/read-models";

export default async function ActivityPage() {
  await requireWorkspaceAccess();
  const actor = await getViewerActor();
  const [{ tasks }, { bots }] = await Promise.all([
    getActivityReadModel(actor),
    listBotsReadModel(actor),
  ]);

  return (
    <PageFrame
      eyebrow="Execution"
      title="What the bots are doing right now"
      description="Track ongoing and recent task runs so you know how each topic’s runtime work is progressing."
      actions={<ActionButton href="/activity/logs" label="Open Audit Log" secondary />}
    >
      <div className="space-y-3">
        {tasks.length ? (
          tasks.map((task) => {
            const sourceBot = bots.find((bot) => bot.id === task.sourceBotId);
            const targetBot = bots.find((bot) => bot.id === task.targetBotId);

            return (
              <Link
                key={task.id}
                href={`/tasks/${task.id}`}
                className="block rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4 transition hover:bg-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-medium">
                    {sourceBot?.name || "Bot"}
                    {targetBot ? ` → ${targetBot.name}` : ""}
                    {" "}
                    · {task.title}
                  </p>
                  <StatusPill status={task.status} />
                </div>
                <p className="mt-2 text-sm text-muted">{task.update}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-muted">
                  <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
                    {task.toolEventCount} tool events
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
                    {task.toolFailureCount} tool failures
                  </span>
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
                        </div>
                        <span className="text-muted">{event.createdAt}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
                <p className="mt-3 text-xs font-medium text-muted">{task.elapsed} elapsed</p>
              </Link>
            );
          })
        ) : (
          <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-6 text-sm text-muted">
            No task runs yet.
          </div>
        )}
      </div>
    </PageFrame>
  );
}

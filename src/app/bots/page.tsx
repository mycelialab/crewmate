import { ActionButton } from "@/components/action-button";
import { PageFrame } from "@/components/page-frame";
import { StatusPill } from "@/components/status-pill";
import { getViewerActor, requireWorkspaceAccess } from "@/lib/auth/guards";
import { listBotsReadModel } from "@/lib/data/read-models";

export default async function BotsPage() {
  await requireWorkspaceAccess();
  const actor = await getViewerActor();
  const { bots } = await listBotsReadModel(actor);

  return (
    <PageFrame
      eyebrow="Bots"
      title="Specialists you can come back to."
      description="The contact list makes role boundaries legible. Each bot advertises what it is for, what it can delegate, and how much work currently lives under it."
      actions={<ActionButton href="/bots/new" label="New Bot" />}
    >
      {bots.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {bots.map((bot) => (
            <article key={bot.id} className="panel rounded-[28px] px-6 py-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="eyebrow mb-2">{bot.topicsCount} topics</p>
                  <h3 className="text-2xl font-semibold">{bot.name}</h3>
                  <p className="mt-2 text-sm text-muted">{bot.tagline}</p>
                </div>
                <StatusPill status={bot.status} />
              </div>

              <p className="mt-5 text-sm leading-6 text-muted">{bot.description}</p>

              <div className="mt-5">
                <p className="eyebrow mb-2">Capabilities</p>
                <div className="flex flex-wrap gap-2">
                  {bot.capabilities.map((capability) => (
                    <span
                      key={capability}
                      className="rounded-full border border-[var(--border)] bg-white/80 px-3 py-1.5 text-xs font-medium"
                    >
                      {capability}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex gap-3">
                <ActionButton href={`/bots/${bot.id}`} label="Open" />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="panel-strong rounded-[28px] px-6 py-6">
          <p className="eyebrow mb-3">No Bots Yet</p>
          <h3 className="max-w-2xl text-2xl font-semibold tracking-tight">
            Your workspace is ready, but there are no specialists in it yet.
          </h3>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
            Create one bot with a clear role and use it for a single real task first. You can add more specialists once you see where the workflow actually needs separation.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ActionButton href="/bots/new" label="Create Your First Bot" />
            <ActionButton href="/" label="Back Home" secondary />
          </div>
        </section>
      )}
    </PageFrame>
  );
}

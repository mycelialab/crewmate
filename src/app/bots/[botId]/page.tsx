import { notFound } from "next/navigation";
import { createTopicAction, setBotSkillEnabledAction } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { PageFrame } from "@/components/page-frame";
import { StatusPill } from "@/components/status-pill";
import { getViewerActor, requireWorkspaceAccess } from "@/lib/auth/guards";
import { getBotDetailReadModel } from "@/lib/data/read-models";

export default async function BotDetailPage({
  params,
}: {
  params: Promise<{ botId: string }>;
}) {
  const { botId } = await params;
  await requireWorkspaceAccess();
  const actor = await getViewerActor();
  const botDetail = await getBotDetailReadModel(botId, actor);

  if (!botDetail) {
    notFound();
  }

  const { bot, skills, topics: botTopics } = botDetail;
  const enabledSkills = skills.filter((skill) => skill.isEnabled);
  const disabledSkills = skills.filter((skill) => !skill.isEnabled);

  return (
    <PageFrame
      eyebrow="Specialist configuration"
      title={`Bot • ${bot.name}`}
      description="Fine-tune the specialist when you need different skill coverage. Most work happens through topics."
      actions={
        <>
          <ActionButton href="/bots/new" label="Edit Bot" secondary />
          <ActionButton href={botTopics[0] ? `/topics/${botTopics[0].id}` : "/"} label="View Topic" secondary />
        </>
      }
    >
      <div className="space-y-6">
        <section className="panel rounded-[28px] border border-dashed border-[var(--border)] bg-white/80 px-6 py-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="eyebrow text-xs uppercase tracking-[0.3em] text-muted">Identity</p>
              <h2 className="text-3xl font-semibold">{bot.name}</h2>
              <p className="mt-2 text-sm text-muted">{bot.description}</p>
            </div>
            <StatusPill status={bot.status} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted">
            {bot.capabilities.map((capability) => (
              <span key={capability} className="rounded-full border border-[var(--border)] px-3 py-1">
                {capability}
              </span>
            ))}
          </div>
        </section>

        <section className="panel rounded-[28px] border border-[var(--border)] bg-white/80 px-6 py-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow text-xs uppercase tracking-[0.3em] text-muted">Skill controls</p>
              <p className="text-sm text-muted">Decide which skills this bot will publish into topics.</p>
            </div>
            <span className="text-xs text-muted">
              {enabledSkills.length}/{skills.length} enabled
            </span>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            {enabledSkills.map((skill) => (
              <StatusPill key={skill.key} status="active" />
            ))}
            {disabledSkills.length ? (
              <span className="text-xs text-muted">{disabledSkills.length} skills disabled</span>
            ) : null}
          </div>
          <div className="mt-4 space-y-3">
            {skills.map((skill) => (
              <div
                key={skill.key}
                className="rounded-[24px] border border-[var(--border)] bg-white/70 px-5 py-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-base font-medium">{skill.label}</p>
                    <p className="mt-1 text-sm text-muted">{skill.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={skill.isEnabled ? "active" : "updated"} />
                    <form action={setBotSkillEnabledAction}>
                      <input type="hidden" name="botId" value={bot.id} />
                      <input type="hidden" name="skillKey" value={skill.key} />
                      <input
                        type="hidden"
                        name="nextValue"
                        value={skill.isEnabled ? "disabled" : "enabled"}
                      />
                      <button
                        className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1 text-xs font-medium"
                        type="submit"
                      >
                        {skill.isEnabled ? "Disable" : "Enable"}
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel rounded-[28px] border border-[var(--border)] bg-white/80 px-6 py-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow text-xs uppercase tracking-[0.3em] text-muted">Topics</p>
              <p className="text-sm text-muted">
                Topics remain the live work view; use this form to help them start faster.
              </p>
            </div>
            <ActionButton href="/" label="Browse topics" secondary />
          </div>
          <form action={createTopicAction} className="mt-4 space-y-3">
            <input type="hidden" name="botId" value={bot.id} />
            <input
              name="title"
              placeholder="Topic title"
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--background-strong)] px-4 py-3 text-sm outline-none"
            />
            <textarea
              name="goal"
              rows={3}
              placeholder="Define the goal for this topic."
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--background-strong)] px-4 py-3 text-sm outline-none"
            />
            <input
              name="constraints"
              placeholder="Constraints (optional)"
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--background-strong)] px-4 py-3 text-sm outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-full bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background-strong)]"
              >
                Create topic
              </button>
            </div>
          </form>
          <div className="mt-4 space-y-3">
            {botTopics.map((topic) => (
              <a
                key={topic.id}
                href={`/topics/${topic.id}`}
                className="block rounded-[20px] border border-[var(--border)] bg-white/75 px-4 py-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium">{topic.title}</p>
                  <StatusPill status={topic.status} />
                </div>
                <p className="mt-1 text-sm text-muted line-clamp-2">{topic.goal}</p>
              </a>
            ))}
          </div>
        </section>
      </div>
    </PageFrame>
  );
}

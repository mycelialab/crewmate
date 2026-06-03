import { ActionButton } from "@/components/action-button";
import { PageFrame } from "@/components/page-frame";
import { createBotAction } from "@/app/actions";
import { requireWorkspaceAccess } from "@/lib/auth/guards";

const toneOptions = [
  "Structured",
  "Socratic",
  "Evidence-first",
  "Concise",
];

export default async function NewBotPage() {
  await requireWorkspaceAccess();

  return (
    <PageFrame
      eyebrow="Specialist onboarding"
      title="Add a secondary specialist"
      description="Introducing a new specialist should feel like adding a tool to the team, not another workflow to manage."
      actions={<ActionButton href="/bots" label="Back to Specialists" secondary />}
    >
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <form action={createBotAction} className="panel rounded-[28px] bg-white/90 px-6 py-6">
          <div className="space-y-5">
            <label className="block space-y-2 text-sm">
              <span className="eyebrow text-xs uppercase tracking-[0.3em]">Name</span>
              <input
                name="name"
                defaultValue="Growth Coder"
                className="w-full rounded-2xl border border-[var(--border)] bg-transparent px-4 py-3 text-sm outline-none"
              />
            </label>
            <label className="block space-y-2 text-sm">
              <span className="eyebrow text-xs uppercase tracking-[0.3em]">Role</span>
              <input
                name="roleSummary"
                defaultValue="software builder for activation experiments"
                className="w-full rounded-2xl border border-[var(--border)] bg-transparent px-4 py-3 text-sm outline-none"
              />
            </label>
            <label className="block space-y-2 text-sm">
              <span className="eyebrow text-xs uppercase tracking-[0.3em]">Description</span>
              <textarea
                name="description"
                defaultValue="Designs experiments, implementation plans, and code changes for growth surfaces."
                rows={4}
                className="w-full rounded-2xl border border-[var(--border)] bg-transparent px-4 py-3 text-sm outline-none"
              />
            </label>
          </div>
          <div className="mt-6 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Style defaults</p>
            <div className="flex flex-wrap gap-2 text-xs text-muted">
              {toneOptions.map((option) => (
                <span key={option} className="rounded-full border border-[var(--border)] px-3 py-1">
                  {option}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-6 flex justify-end">
            <button className="rounded-full bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background-strong)]">
              Add specialist
            </button>
          </div>
        </form>

        <section className="panel rounded-[28px] bg-white/90 px-6 py-6">
          <p className="eyebrow text-xs uppercase tracking-[0.3em] text-muted">Why add a specialist?</p>
          <p className="mt-2 text-sm text-muted">
            Specialists live inside topics. They do the thinking while the topic shell keeps chats lightweight.
            Use this form to hand off responsibilities without leaving the topic experience.
          </p>
          <div className="mt-5 space-y-3 text-sm text-muted">
            <div className="rounded-[20px] border border-dashed border-[var(--border)] px-4 py-3">
              <p className="font-medium">Define a role</p>
              <p className="text-xs text-muted">Keep the description focused on outcomes.</p>
            </div>
            <div className="rounded-[20px] border border-dashed border-[var(--border)] px-4 py-3">
              <p className="font-medium">Tune tone</p>
              <p className="text-xs text-muted">The tone tags above can be adjusted later via advanced edits.</p>
            </div>
            <div className="rounded-[20px] border border-dashed border-[var(--border)] px-4 py-3">
              <p className="font-medium">Delegation-ready</p>
              <p className="text-xs text-muted">Topics will route work to this specialist when needed.</p>
            </div>
          </div>
        </section>
      </div>
    </PageFrame>
  );
}

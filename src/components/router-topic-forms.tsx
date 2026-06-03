"use client";

import {
  createRouterTopicAction,
  postTopicMessageAction,
  updateTopicAction,
  updateTopicLifecycleAction,
} from "@/app/actions";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

export function RouterTopicComposer({
  botName,
  topicId,
  helperText,
  placeholder,
  replyToMessageId,
  replyToMessageLabel,
  replyToMessagePreview,
  quoteMessageId,
  quoteMessageLabel,
  quoteMessagePreview,
}: {
  botName: string;
  topicId: string;
  helperText: string;
  placeholder: string;
  replyToMessageId?: string;
  replyToMessageLabel?: string;
  replyToMessagePreview?: string;
  quoteMessageId?: string;
  quoteMessageLabel?: string;
  quoteMessagePreview?: string;
}) {
  const hasReplyContext = Boolean(replyToMessageId);
  const hasQuoteContext = Boolean(quoteMessageId);

  return (
    <form
      action={postTopicMessageAction}
      className="rounded-[20px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.07),rgba(255,255,255,0.03))] p-2.5 shadow-[0_14px_32px_rgba(2,6,23,0.22)]"
    >
      <input type="hidden" name="topicId" value={topicId} />
      {hasReplyContext ? <input type="hidden" name="replyToMessageId" value={replyToMessageId} /> : null}
      {hasQuoteContext ? <input type="hidden" name="quoteMessageId" value={quoteMessageId} /> : null}
      {hasReplyContext || hasQuoteContext ? (
        <ComposerContextBar
          replyToMessageLabel={replyToMessageLabel}
          replyToMessagePreview={replyToMessagePreview}
          quoteMessageLabel={quoteMessageLabel}
          quoteMessagePreview={quoteMessagePreview}
        />
      ) : null}
      <ComposerInputArea botName={botName} helperText={helperText} placeholder={placeholder} />
    </form>
  );
}

function ComposerInputArea({
  botName,
  helperText,
  placeholder,
}: {
  botName: string;
  helperText: string;
  placeholder: string;
}) {
  const { pending } = useFormStatus();

  return (
    <>
      <div className="flex items-start gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-cyan-300/15 bg-cyan-300/10 text-[11px] font-semibold text-cyan-50">
          {getInitials(botName)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/38">Message Router</p>
            <p className="text-[11px] text-white/35">{pending ? "Sending into the topic timeline…" : helperText}</p>
          </div>
          <textarea
            name="text"
            rows={2}
            placeholder={placeholder}
            disabled={pending}
            className="mt-1.5 w-full rounded-[16px] border border-white/10 bg-black/20 px-3 py-2.5 text-sm leading-5 text-white outline-none placeholder:text-white/30 disabled:cursor-wait disabled:opacity-70"
          />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] leading-5 text-white/40">
          {pending ? "Crewmate is adding your message to this topic and preparing the next run." : "Press send to continue in this topic."}
        </p>
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[var(--foreground)] shadow-[0_10px_24px_rgba(255,255,255,0.12)] disabled:cursor-wait disabled:opacity-80"
        >
          {pending ? "Sending…" : "Send"}
        </button>
      </div>
    </>
  );
}

function ComposerContextBar({
  replyToMessageLabel,
  replyToMessagePreview,
  quoteMessageLabel,
  quoteMessagePreview,
}: {
  replyToMessageLabel?: string;
  replyToMessagePreview?: string;
  quoteMessageLabel?: string;
  quoteMessagePreview?: string;
}) {
  const replyText = buildContextText(replyToMessageLabel, replyToMessagePreview, "Replying to");
  const quoteText = buildContextText(quoteMessageLabel, quoteMessagePreview, "Quoting");

  return (
    <div className="mb-2.5 rounded-[18px] border border-cyan-300/15 bg-cyan-300/8 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-50/80">
          Reply / Quote
        </span>
        {replyText ? (
          <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[11px] text-white/75">
            {replyText}
          </span>
        ) : null}
        {quoteText ? (
          <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[11px] text-white/75">
            {quoteText}
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 text-[11px] leading-5 text-cyan-50/65">
        The router will keep this message anchored to the selected context once the backend starts sending those fields.
      </p>
    </div>
  );
}

function buildContextText(label?: string, preview?: string, prefix?: string) {
  if (label && preview) {
    return `${prefix} ${label} · ${preview}`;
  }

  if (label) {
    return `${prefix} ${label}`;
  }

  if (preview) {
    return `${prefix} ${preview}`;
  }

  return null;
}

export function RouterTopicEmptyStateForm() {
  return (
    <NewTopicLauncher
      buttonLabel="Start a new chat"
      title="Pick a thread to continue"
      description="The inbox stays quiet until you open a topic. Start a new chat only when you want to create one."
      compact
    />
  );
}

export function RouterTopicQuickStartForm() {
  return (
    <NewTopicLauncher
      buttonLabel="New Chat"
      title="Start with the router"
      description="Open a fresh topic like a conversation. The router bot joins automatically and decides the first handoff."
      triggerStyle="compact"
    />
  );
}

function NewTopicLauncher({
  buttonLabel,
  title,
  description,
  compact = false,
  triggerStyle = "card",
}: {
  buttonLabel: string;
  title: string;
  description: string;
  compact?: boolean;
  triggerStyle?: "card" | "compact";
}) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={
          triggerStyle === "compact"
            ? "rounded-full border border-white/15 bg-white px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--foreground)] transition hover:scale-[1.02] sm:px-4 sm:text-[11px]"
            : `flex w-full items-center justify-between gap-3 rounded-[24px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03))] px-4 py-4 text-left transition hover:border-white/15 hover:bg-white/8 ${
                compact ? "min-h-[5rem]" : "min-h-[5.75rem]"
              }`
        }
      >
        {triggerStyle === "compact" ? (
          buttonLabel
        ) : (
          <>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-50/70">New conversation</p>
              <p className="mt-1 text-sm font-medium text-white">{buttonLabel}</p>
              <p className="mt-1 text-xs leading-5 text-white/45">
                {compact ? "Open the composer only when you need it." : "Keep the inbox clean. Create a topic from this button."}
              </p>
            </div>
            <span className="rounded-full border border-cyan-300/15 bg-cyan-300/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-50">
              Open
            </span>
          </>
        )}
      </button>

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close new chat"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setIsOpen(false)}
          />
          <form
            action={createRouterTopicAction}
            className="relative z-10 w-full max-w-[34rem] space-y-5 rounded-[30px] border border-white/10 bg-[linear-gradient(180deg,rgba(8,15,29,0.98),rgba(15,23,42,0.96))] p-5 shadow-[0_30px_120px_rgba(2,6,23,0.6)] sm:p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-300/15 bg-cyan-300/10 text-sm font-semibold text-cyan-50">
                RT
              </div>
              <div className="min-w-0">
                <p className="text-lg font-semibold text-white">{title}</p>
                <p className="mt-1 text-sm leading-6 text-white/55">{description}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="ml-auto rounded-full border border-white/10 bg-white/8 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60"
              >
                Close
              </button>
            </div>

            <label className="block space-y-1 text-sm text-white/70">
              <span className="font-medium">Give the thread a short name</span>
              <input
                name="title"
                placeholder="Board meeting prep"
                className="w-full rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-white/30"
              />
            </label>
            <label className="block space-y-1 text-sm text-white/70">
              <span className="font-medium">What needs to happen?</span>
              <textarea
                name="goal"
                rows={4}
                placeholder="I need a clean board meeting prep pack: agenda draft, key talking points, and a short risks summary."
                className="w-full rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-white/30"
              />
            </label>
            <label className="block text-sm text-white/70">
              <span className="font-medium">Anything the router should respect? (optional)</span>
              <input
                name="constraints"
                placeholder="Need first pass in 30 minutes. Keep it concise."
                className="mt-1 w-full rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-white/30"
              />
            </label>
            <div className="rounded-[20px] border border-cyan-300/15 bg-cyan-300/8 px-4 py-3 text-xs leading-5 text-cyan-50/70">
              The router bot joins automatically and decides the first handoff.
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-white/40">Opening a topic keeps the shell focused on conversation.</p>
              <button
                type="submit"
                className="rounded-full bg-white px-4 py-3 text-sm font-semibold text-[var(--foreground)]"
              >
                Open Topic
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}

export function TopicHeaderEditor({
  topicId,
  title,
  goal,
  constraints,
  lifecycleStatus,
}: {
  topicId: string;
  title: string;
  goal: string;
  constraints?: string | null;
  lifecycleStatus: "draft" | "active" | "paused" | "complete" | "archived";
}) {
  return (
    <details className="mt-1.5 rounded-[16px] border border-white/10 bg-white/5 px-2.5 py-2">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-[14px] px-0.5 py-0.5 text-left text-sm text-white">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">Topic brief</p>
          <p className="truncate text-sm font-medium text-white/88">{title}</p>
        </div>
        <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">
          Open
        </span>
      </summary>
      <div className="mt-2 rounded-[16px] border border-white/10 bg-black/15 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">Current brief</p>
        <p className="mt-1 text-sm leading-5 text-white/72">{goal}</p>
        {constraints ? (
          <p className="mt-1.5 text-[11px] leading-5 text-white/45">Constraint · {constraints}</p>
        ) : null}
      </div>

      <form action={updateTopicAction} className="mt-2 space-y-2">
        <input type="hidden" name="topicId" value={topicId} />
        <label className="block space-y-1.5 text-sm text-white/65">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">
            Title
          </span>
          <input
            name="title"
            defaultValue={title}
            className="w-full rounded-[16px] border border-white/10 bg-black/20 px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-white/25"
          />
        </label>
        <label className="block space-y-1.5 text-sm text-white/65">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">
            Goal
          </span>
          <textarea
            name="goal"
            rows={3}
            defaultValue={goal}
            className="w-full rounded-[16px] border border-white/10 bg-black/20 px-3.5 py-2.5 text-sm leading-6 text-white outline-none placeholder:text-white/25"
          />
        </label>
        <label className="block space-y-1.5 text-sm text-white/65">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">
            Constraints <span className="text-white/25">(optional)</span>
          </span>
          <input
            name="constraints"
            defaultValue={constraints ?? ""}
            className="w-full rounded-[16px] border border-white/10 bg-black/20 px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-white/25"
          />
        </label>
        <div className="flex justify-end pt-1">
          <button
            type="submit"
            className="rounded-full border border-white/10 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--foreground)] shadow-[0_10px_24px_rgba(15,23,42,0.18)]"
          >
            Save changes
          </button>
        </div>
      </form>

      <div className="mt-2 rounded-[16px] border border-white/10 bg-black/15 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">Lifecycle</p>
          <p className="text-[11px] text-white/40">Changes are recorded in the timeline.</p>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {getLifecycleOptions(lifecycleStatus).map((option) => (
            <form key={option.value} action={updateTopicLifecycleAction}>
              <input type="hidden" name="topicId" value={topicId} />
              <input type="hidden" name="lifecycleStatus" value={option.value} />
              <button
                type="submit"
                className={`rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                  option.primary
                    ? "border border-white/10 bg-white text-[var(--foreground)] shadow-[0_10px_24px_rgba(15,23,42,0.18)]"
                    : "border border-white/10 bg-black/20 text-white/80"
                }`}
              >
                {option.label}
              </button>
            </form>
          ))}
        </div>
      </div>
    </details>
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

function getLifecycleOptions(status: "draft" | "active" | "paused" | "complete" | "archived") {
  if (status === "draft" || status === "active") {
    return [
      { value: "paused" as const, label: "Pause" },
      { value: "complete" as const, label: "Complete", primary: true },
      { value: "archived" as const, label: "Archive" },
    ];
  }

  if (status === "paused") {
    return [
      { value: "active" as const, label: "Resume", primary: true },
      { value: "complete" as const, label: "Complete" },
      { value: "archived" as const, label: "Archive" },
    ];
  }

  if (status === "complete") {
    return [
      { value: "active" as const, label: "Reopen", primary: true },
      { value: "archived" as const, label: "Archive" },
    ];
  }

  return [{ value: "active" as const, label: "Reopen", primary: true }];
}

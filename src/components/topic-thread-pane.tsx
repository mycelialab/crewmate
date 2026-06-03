import type { ReactNode } from "react";
import Link from "next/link";
import { decideTaskRunAction } from "@/app/actions";
import { StatusPill } from "@/components/status-pill";
import type { ArtifactParticipant } from "@/lib/data/read-models";

export type MessageEntry = {
  id: string;
  kind: "user" | "bot" | "system" | "delegation" | "task";
  actor?: string;
  text: string;
  replyToMessageId?: string;
  replyToPreview?: string;
  quoteMessageId?: string;
  quotePreview?: string;
  meta?: string;
  detail?: string;
  event?: string;
  referenceTopicId?: string;
  referenceTopicTitle?: string;
  contextType?: string;
  contextDecision?: "pending" | "accepted" | "rejected";
  status?: "active" | "running" | "waiting" | "failed" | "done";
  chips?: string[];
  taskRunId?: string;
};

export function TopicThreadPane({
  topicTitle,
  leadBotName,
  participants: _participants,
  description,
  messages,
  headerMeta,
  headerEditor,
  routeNotice,
  composer,
}: {
  topicTitle: string;
  leadBotName: string;
  participants: ArtifactParticipant[];
  description?: string;
  messages: MessageEntry[];
  headerMeta?: ReactNode;
  headerEditor?: ReactNode;
  routeNotice?: ReactNode;
  composer?: ReactNode;
}) {
  void _participants;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <header className="shrink-0 rounded-[16px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.05),rgba(255,255,255,0.02))] px-3 py-2 sm:px-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="eyebrow text-[9px] text-white/35">Topic</p>
              <h2 className="text-[1.05rem] font-semibold tracking-tight text-white sm:text-[1.2rem]">{topicTitle}</h2>
            </div>
            {description ? <p className="mt-0.5 max-w-2xl truncate text-[11px] leading-4 text-white/42">{description}</p> : null}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-white/55">
              {leadBotName}
            </span>
            {headerMeta}
          </div>
        </div>
      </header>

      {headerEditor ? <div className="shrink-0">{headerEditor}</div> : null}
      {routeNotice ? <div className="shrink-0">{routeNotice}</div> : null}

      <div className="min-h-0 flex flex-1 flex-col gap-2 overflow-y-auto rounded-[20px] border border-white/10 bg-[#0f172a] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] sm:p-3">
        {messages.length ? (
          messages.map((message) => {
            if (message.kind === "system") {
              const systemTone = getSystemTone(message);
              const systemTitle = getSystemTitle(message);

              if (message.event === "context_attached" || message.contextDecision) {
                const decisionTone =
                  message.contextDecision === "rejected" || message.event === "context_rejected"
                    ? "rejected"
                    : message.contextDecision === "pending" || message.event === "context_proposed"
                      ? "pending"
                      : "accepted";
                const contextLabel = getContextImportLabel(message.contextType);
                const sourceTitle = message.referenceTopicTitle ?? "Context from another thread";
                const sourceMeta = message.referenceTopicId ? `Topic ${message.referenceTopicId.slice(0, 8)}` : null;
                const summary =
                  message.meta ??
                  "The router carried this context into the thread so the conversation can keep moving with the right background.";

                return (
                  <div
                    key={message.id}
                    id={`message-${message.id}`}
                    className={`max-w-[88%] rounded-[16px] border px-3 py-2 ${
                      decisionTone === "accepted"
                        ? "border-cyan-400/18 bg-cyan-400/8"
                        : decisionTone === "pending"
                          ? "border-amber-300/22 bg-amber-300/7"
                          : "border-rose-300/22 bg-rose-300/7"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                          decisionTone === "accepted"
                            ? "border-cyan-400/20 bg-cyan-400/10 text-cyan-100"
                            : decisionTone === "pending"
                              ? "border-amber-300/20 bg-amber-300/10 text-amber-100"
                              : "border-rose-300/20 bg-rose-300/10 text-rose-100"
                        }`}
                      >
                        {decisionTone === "accepted"
                          ? "Accepted"
                          : decisionTone === "pending"
                            ? "Pending"
                            : "Rejected"}
                      </span>
                      <span className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
                        {contextLabel}
                      </span>
                      {sourceMeta ? (
                        <span className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/50">
                          {sourceMeta}
                        </span>
                      ) : null}
                      {message.referenceTopicId ? (
                        <Link
                          href={`/topics/${message.referenceTopicId}`}
                          className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55 transition hover:border-white/20 hover:bg-white/8"
                        >
                          Open topic
                        </Link>
                      ) : null}
                    </div>
                    <p className="mt-2 text-sm font-medium text-white">{sourceTitle}</p>
                    <p className="mt-1 text-[13px] leading-5 text-white/68">{summary}</p>
                  </div>
                );
              }

              const accentClass = getSystemAccentClass(systemTone);
              return (
                <div key={message.id} id={`message-${message.id}`} className="flex scroll-mt-4 justify-center py-0.5">
                  <div className={`flex max-w-[82%] gap-2 rounded-[16px] border px-3 py-2 ${accentClass}`}>
                    <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-current/80" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em]">{systemTitle}</p>
                      <p className="mt-1 text-[13px] font-medium leading-5">{message.text}</p>
                      {message.meta ? <p className="mt-1 text-[11px] opacity-80">{message.meta}</p> : null}
                    </div>
                  </div>
                </div>
              );
            }

            if (message.kind === "delegation") {
              return (
                <div
                  key={message.id}
                  id={`message-${message.id}`}
                  className="max-w-[92%] rounded-[24px] border border-cyan-400/15 bg-[linear-gradient(135deg,rgba(34,211,238,0.08),rgba(15,23,42,0.84))] px-4 py-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-100/70">
                        Bot Handoff
                      </p>
                      <p className="mt-1 text-sm font-medium text-white">{message.actor ?? "Delegation"}</p>
                    </div>
                    {message.status ? <StatusPill status={message.status} /> : null}
                  </div>
                    <p className="mt-3 text-sm leading-6 text-white">{message.text}</p>
                    <MessageContextPreview message={message} />
                    {message.meta ? <p className="mt-3 text-sm text-cyan-50/75">{message.meta}</p> : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {message.detail ? (
                      <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] font-medium text-white/55">
                        {message.detail}
                      </span>
                    ) : null}
                    {message.chips?.map((chip) => (
                      <span
                        key={`${message.id}-${chip}`}
                        className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] font-medium text-white/55"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
              );
            }

            if (message.kind === "task") {
              const isApproval = message.status === "waiting";
              const isFailure = message.status === "failed";
              const taskTone = getTaskTone(message.status);

              return (
                <div
                  key={message.id}
                  id={`message-${message.id}`}
                  className={`max-w-[92%] rounded-[24px] border px-4 py-3.5 ${
                    isApproval
                      ? "border-amber-300/20 bg-[linear-gradient(135deg,rgba(251,191,36,0.1),rgba(15,23,42,0.84))]"
                      : isFailure
                        ? "border-rose-300/20 bg-[linear-gradient(135deg,rgba(244,63,94,0.12),rgba(15,23,42,0.84))]"
                        : "border-emerald-300/15 bg-[linear-gradient(135deg,rgba(16,185,129,0.08),rgba(15,23,42,0.84))]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={`text-[11px] font-semibold uppercase tracking-[0.18em] ${
                            taskTone.label
                          }`}
                        >
                          {isApproval ? "Router asks for a decision" : "Execution update"}
                        </p>
                        {isApproval ? (
                          <span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-50">
                            Your turn
                          </span>
                        ) : null}
                      </div>
                    <p className="mt-1 text-sm font-semibold text-white">{message.text}</p>
                  </div>
                  {message.status ? <StatusPill status={message.status} /> : null}
                </div>

                  {message.meta ? (
                    <p className="mt-2.5 max-w-2xl text-sm leading-5 text-white/75">{message.meta}</p>
                  ) : null}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {message.taskRunId ? (
                      <Link
                        href={`/tasks/${message.taskRunId}`}
                        className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-50 transition hover:border-cyan-300/30 hover:bg-cyan-300/15"
                      >
                        Open task
                      </Link>
                    ) : null}
                    {message.actor ? (
                      <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] font-medium text-white/70">
                        {message.actor}
                      </span>
                    ) : null}
                    {message.detail ? (
                      <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] font-medium text-white/55">
                        {message.detail}
                      </span>
                    ) : null}
                    {message.chips?.map((chip) => (
                      <span
                        key={`${message.id}-${chip}`}
                        className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] font-medium text-white/55"
                      >
                        {chip}
                        </span>
                      ))}
                  </div>
                  <CompactMetaRow message={message} />
                  {isApproval && message.taskRunId ? (
                    <div className="mt-3 rounded-[20px] border border-white/10 bg-black/20 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">
                        Router decision
                      </p>
                      <p className="mt-1 text-xs leading-5 text-white/45">
                        Approve if the task is on track, or send it back if it needs another pass.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <form action={decideTaskRunAction}>
                          <input type="hidden" name="taskRunId" value={message.taskRunId} />
                          <input type="hidden" name="decision" value="approve" />
                          <button
                            type="submit"
                            className="rounded-full bg-emerald-300 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-black shadow-[0_10px_24px_rgba(16,185,129,0.22)]"
                          >
                            Approve task
                          </button>
                        </form>
                        <form action={decideTaskRunAction}>
                          <input type="hidden" name="taskRunId" value={message.taskRunId} />
                          <input type="hidden" name="decision" value="reject" />
                          <button
                            type="submit"
                            className="rounded-full border border-rose-300/20 bg-rose-300/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-rose-50"
                          >
                            Send back
                          </button>
                        </form>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-white/40">
                        Approving keeps the thread moving. Sending back marks the task as canceled and records the decision.
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            }

            const isUser = message.kind === "user";

            return (
              <div
                key={message.id}
                id={`message-${message.id}`}
                className={`rounded-[20px] px-3.5 py-2.5 ${
                  isUser
                    ? "ml-auto max-w-[85%] bg-white text-[var(--foreground)] shadow-[0_18px_40px_rgba(255,255,255,0.08)]"
                    : "max-w-[90%] border border-white/10 bg-white/6 text-white"
                }`}
              >
                {message.actor ? (
                  <p
                    className={`text-xs font-medium uppercase tracking-[0.08em] ${
                      isUser ? "text-black/45" : "text-white/45"
                    }`}
                  >
                    {message.actor}
                  </p>
                ) : null}
                <p className="mt-1.5 text-sm leading-6">{message.text}</p>
                <MessageContextPreview message={message} compact />
                {message.meta ? (
                  <p className={`mt-2 text-xs ${isUser ? "text-black/45" : "text-white/45"}`}>{message.meta}</p>
                ) : null}
                <CompactMetaRow message={message} />
              </div>
            );
          })
        ) : (
          <p className="text-sm text-white/55">No messages yet. Start the conversation with the router bot.</p>
        )}
      </div>

      {composer ? <div className="shrink-0">{composer}</div> : null}
    </div>
  );
}

function getSystemAccentClass(variant: ReturnType<typeof getSystemTone>) {
  if (variant === "routing") {
    return "border-cyan-300/20 bg-cyan-300/10 text-cyan-50";
  }

  if (variant === "context") {
    return "border-cyan-300/20 bg-cyan-300/10 text-cyan-50";
  }

  if (variant === "participant") {
    return "border-sky-300/20 bg-sky-300/10 text-sky-50";
  }

  if (variant === "lifecycle") {
    return "border-amber-300/20 bg-amber-300/10 text-amber-50";
  }

  if (variant === "approval") {
    return "border-rose-300/20 bg-rose-300/10 text-rose-50";
  }

  return "border-white/10 bg-white/8 text-white/75";
}

function getSystemTone(message: Pick<MessageEntry, "event" | "text" | "meta">) {
  const text = `${message.text} ${message.meta ?? ""}`.toLowerCase();

  if (message.event === "inbox_topic_started" || text.includes("inbox") || text.includes("handed the work off")) {
    return "routing" as const;
  }

  if (message.event === "context_attached" || text.includes("context") || text.includes("attached")) {
    return "context" as const;
  }

  if (
    text.includes("participant") ||
    text.includes("invite") ||
    text.includes("joined") ||
    text.includes("presence")
  ) {
    return "participant" as const;
  }

  if (
    text.includes("paused") ||
    text.includes("resumed") ||
    text.includes("completed") ||
    text.includes("archived") ||
    text.includes("reopened") ||
    text.includes("updated")
  ) {
    return "lifecycle" as const;
  }

  if (text.includes("approval") || text.includes("confirm")) {
    return "approval" as const;
  }

  return "activity" as const;
}

function getSystemTitle(message: Pick<MessageEntry, "event" | "text" | "meta">) {
  switch (getSystemTone(message)) {
    case "routing":
      return "Inbox handoff";
    case "context":
      return "Context carried in";
    case "participant":
      return "People update";
    case "lifecycle":
      return "Topic moved";
    case "approval":
      return "Router decision";
    default:
      return "Thread update";
  }
}

function getContextImportLabel(contextType?: string) {
  if (contextType === "topic") {
    return "Topic link";
  }

  return "Note link";
}

function MessageContextPreview({
  message,
  compact = false,
}: {
  message: MessageEntry;
  compact?: boolean;
}) {
  const hasReply = Boolean(message.replyToMessageId || message.replyToPreview);
  const hasQuote = Boolean(message.quoteMessageId || message.quotePreview);

  if (!hasReply && !hasQuote) {
    return null;
  }

  if (compact) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {hasReply ? (
          <span className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[10px] font-medium text-white/65">
            Reply · {message.replyToPreview ?? "Anchored to earlier message"}
          </span>
        ) : null}
        {hasQuote ? (
          <span className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[10px] font-medium text-white/65">
            Quote · {message.quotePreview ?? "Quoted text available"}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-[20px] border border-white/10 bg-black/20 px-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        {hasReply ? <MessageIntentPill label="Reply anchor" tone="soft" /> : null}
        {hasQuote ? <MessageIntentPill label="Quote snippet" tone="muted" /> : null}
      </div>

      {hasReply ? (
        <div className="mt-2 rounded-[16px] border border-white/10 bg-white/5 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
            Reply target
          </p>
          <p className="mt-1 line-clamp-2 text-sm leading-6 text-white/70">
            {message.replyToPreview ?? "The original message stays anchored here for context."}
          </p>
        </div>
      ) : null}

      {hasQuote ? (
        <div className="mt-2 rounded-[16px] border border-white/10 bg-white/5 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
            Quoted text
          </p>
          <p className="mt-1 line-clamp-3 text-sm leading-6 text-white/70">
            {message.quotePreview ?? "Quoted text will appear here once available."}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function MessageIntentPill({
  label,
  tone,
}: {
  label: string;
  tone: "soft" | "muted";
}) {
  return (
    <span
      className={`rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] ${
        tone === "soft"
          ? "border-white/10 bg-white/8 text-white/55"
          : "border-white/10 bg-black/20 text-white/45"
      }`}
    >
      {label}
    </span>
  );
}

function CompactMetaRow({ message }: { message: MessageEntry }) {
  if (message.kind === "system" && message.referenceTopicId) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-white/45">
        <span>Reference attached</span>
        <Link
          href={`/topics/${message.referenceTopicId}`}
          className="rounded-full border border-cyan-400/18 bg-cyan-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-50 transition hover:border-cyan-400/30 hover:bg-cyan-400/15"
        >
          Open source topic
        </Link>
      </div>
    );
  }

  if (message.kind === "task" && message.taskRunId) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-white/45">
        <span>Task update</span>
        <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
          Review
        </span>
      </div>
    );
  }

  if (message.kind === "delegation") {
    return (
      <div className="mt-3 text-[11px] text-white/45">
        Handoff recorded
      </div>
    );
  }

  return null;
}

function getTaskTone(status?: MessageEntry["status"]) {
  if (status === "waiting") {
    return {
      label: "text-amber-100/70",
    };
  }

  if (status === "failed") {
    return {
      label: "text-rose-100/70",
    };
  }

  return {
    label: "text-emerald-100/70",
  };
}

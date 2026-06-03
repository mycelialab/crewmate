"use client";

import { useFormStatus } from "react-dom";

export function InboxRoutingDraftField({
  id,
  defaultValue,
  placeholder,
}: {
  id?: string;
  defaultValue?: string;
  placeholder: string;
}) {
  const { pending } = useFormStatus();

  return (
    <textarea
      id={id}
      name="text"
      rows={6}
      defaultValue={defaultValue}
      placeholder={placeholder}
      disabled={pending}
      className="w-full resize-none rounded-[20px] border border-[var(--border)] bg-[var(--background)] px-4 py-4 text-base leading-7 text-[var(--foreground)] outline-none placeholder:text-[var(--muted)] disabled:cursor-wait disabled:opacity-70"
    />
  );
}

export function InboxRoutingSubmitRow() {
  const { pending } = useFormStatus();

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-[11px] text-[var(--muted)]">
          <span className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1">Route to existing topic</span>
          <span className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1">Open a new topic if needed</span>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-80"
        >
          {pending ? "Routing…" : "Send to Crewmate"}
        </button>
      </div>
      <p className="mt-2 text-[11px] leading-5 text-[var(--muted)]">
        {pending
          ? "Crewmate is checking existing topics, deciding whether to reuse one, and preparing the handoff."
          : "Crewmate first checks existing work, then reuses a topic or starts a new one."}
      </p>
    </div>
  );
}

export function PendingFormButton({
  idleLabel,
  pendingLabel,
  className,
}: {
  idleLabel: string;
  pendingLabel: string;
  className: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingLabel : idleLabel}
    </button>
  );
}

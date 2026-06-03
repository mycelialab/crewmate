export function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const tone =
    normalized === "running"
      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-400"
      : normalized === "waiting" || normalized === "waiting_confirmation"
        ? "border-amber-400/30 bg-amber-400/10 text-amber-400"
        : normalized === "failed" || normalized === "canceled"
          ? "border-rose-400/30 bg-rose-400/10 text-rose-400"
          : normalized === "done" || normalized === "completed" || normalized === "complete"
            ? "border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]"
            : "border-[var(--border)] bg-[var(--panel)] text-[var(--muted)]";

  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize ${tone}`}
    >
      {status}
    </span>
  );
}

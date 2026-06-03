"use client";

import Link from "next/link";
import { useDeferredValue } from "react";
import { useSearchParams } from "next/navigation";

export type TopicSummary = {
  id: string;
  title: string;
  leadBotName: string;
  preview: string;
  lastActivityLabel: string;
  status: string;
  inboxSection: "active" | "paused" | "completed";
  unreadCount: number;
  hasRunningTask: boolean;
  href: string;
};

export function TopicListPane({
  topics,
  selectedTopicId,
  inboxHref,
  isInboxSelected = false,
}: {
  topics: TopicSummary[];
  selectedTopicId?: string;
  inboxHref: string;
  isInboxSelected?: boolean;
}) {
  const searchParams = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const deferredQuery = useDeferredValue(query);
  const normalizedQuery = deferredQuery.trim().toLowerCase();
  const filteredTopics = filterTopics(topics, normalizedQuery);
  const hasAnyTopics = topics.length > 0;
  const hasAnyMatches = filteredTopics.length > 0;
  const matchingCount = filteredTopics.length;

  return (
    <div className="flex h-full flex-col gap-2">
      <header className="rounded-[14px] border border-[var(--border)] bg-[var(--panel)] px-2.5 py-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-[var(--foreground)]">Topics</p>
          <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
            {matchingCount}
          </span>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-2 overflow-y-auto pr-1">
        <Link
          href={appendSearchParams(inboxHref, searchParams)}
          className={`group relative block overflow-hidden rounded-[16px] border px-3 py-4 transition ${
            isInboxSelected
              ? "border-[var(--accent)]/30 bg-[var(--accent-soft)] shadow-[0_14px_36px_rgba(0,0,0,0.12)]"
              : "border-[var(--border)] bg-[var(--panel)] hover:border-[var(--accent)]/30 hover:bg-[var(--panel-strong)]"
          }`}
        >
          <span
            className={`absolute inset-y-3 left-0 w-1 rounded-full ${isInboxSelected ? "bg-[var(--accent)]" : "bg-transparent"}`}
          />
          <div className="flex items-start gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border text-[12px] font-semibold ${
                isInboxSelected
                  ? "border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--background-strong)] text-[var(--foreground)]"
              }`}
            >
              IN
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold text-[var(--foreground)]">Inbox</p>
              <p className="mt-0.5 line-clamp-2 text-[12px] leading-[1.5] text-[var(--muted)]">
                Route work into an existing topic or open a new one automatically.
              </p>
            </div>
          </div>
        </Link>

        {hasAnyTopics ? (
          hasAnyMatches ? (
            filteredTopics.map((topic) => {
              const isActive = topic.id === selectedTopicId;
              const initials = getInitials(topic.leadBotName);
              const statusTone = getStatusTone(topic);

              return (
                <Link
                  key={topic.id}
                  href={appendSearchParams(topic.href, searchParams)}
                  className={`group relative block overflow-hidden rounded-[16px] border px-3 py-4 transition ${
                    isActive
                      ? "border-[var(--accent)]/30 bg-[var(--accent-soft)] shadow-[0_14px_36px_rgba(0,0,0,0.12)]"
                      : "border-[var(--border)] bg-[var(--panel)] hover:border-[var(--accent)]/30 hover:bg-[var(--panel-strong)]"
                  }`}
                >
                  <span
                    className={`absolute inset-y-3 left-0 w-1 rounded-full ${
                      isActive ? "bg-[var(--accent)]" : topic.hasRunningTask ? "bg-emerald-400" : "bg-transparent"
                    }`}
                  />
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border text-[12px] font-semibold ${statusTone}`}
                    >
                      {initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      {/* First row: Title and time */}
                      <div className="flex items-start justify-between gap-2">
                        <p className="flex-1 text-[14px] font-semibold leading-tight text-[var(--foreground)]">{topic.title}</p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-[11px] text-[var(--muted)]">{topic.lastActivityLabel}</span>
                          {topic.unreadCount ? (
                            <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              {topic.unreadCount}
                            </span>
                          ) : topic.hasRunningTask ? (
                            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
                          ) : null}
                        </div>
                      </div>
                      {/* Second row: Preview */}
                      <p className="mt-1 line-clamp-2 text-[12px] leading-[1.5] text-[var(--muted)]">{topic.preview}</p>
                    </div>
                  </div>
                </Link>
              );
            })
          ) : normalizedQuery ? (
            <NoMatchState
              query={query}
              sectionHint="Try a different title or preview phrase, or clear search to browse the full inbox."
            />
          ) : null
        ) : (
          <div className="rounded-[24px] border border-dashed border-[var(--border)] bg-[var(--panel)] px-4 py-5 text-sm text-[var(--muted)]">
            No topics yet. Start a new conversation to get work moving.
          </div>
        )}
      </div>
    </div>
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

function getStatusTone(topic: TopicSummary) {
  if (topic.hasRunningTask) {
    return "border-emerald-400/30 bg-emerald-400/10 text-emerald-400";
  }

  if (topic.status === "failed") {
    return "border-rose-400/30 bg-rose-400/10 text-rose-400";
  }

  if (topic.status === "waiting") {
    return "border-amber-400/30 bg-amber-400/10 text-amber-400";
  }

  if (topic.status === "done") {
    return "border-slate-400/30 bg-slate-400/10 text-slate-300";
  }

  return "border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]";
}

function filterTopics(topics: TopicSummary[], normalizedQuery: string) {
  return topics.filter((topic) => {
    if (!normalizedQuery) {
      return true;
    }

    const searchable = `${topic.title} ${topic.preview}`.toLowerCase();
    return searchable.includes(normalizedQuery);
  });
}

function appendSearchParams(href: string, searchParams: ReturnType<typeof useSearchParams>) {
  const nextParams = new URLSearchParams(searchParams.toString());
  const query = nextParams.toString();

  if (!query) {
    return href;
  }

  return href.includes("?") ? `${href}&${query}` : `${href}?${query}`;
}

function dehydrateQueryLabel(query: string) {
  return query.trim() || "all";
}

function NoMatchState({
  query,
  sectionTitle,
  sectionHint,
}: {
  query: string;
  sectionTitle?: string;
  sectionHint: string;
}) {
  return (
    <div className="rounded-[24px] border border-dashed border-[var(--border)] bg-[var(--panel)] px-4 py-5 text-sm text-[var(--muted)]">
      <p className="font-medium text-[var(--foreground)]">
        {sectionTitle ? `No ${sectionTitle.toLowerCase()} topics` : "No topics"} match &ldquo;{dehydrateQueryLabel(query)}&rdquo;.
      </p>
      <p className="mt-2 text-xs leading-5 text-[var(--muted)]">{sectionHint}</p>
    </div>
  );
}

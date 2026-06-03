import Link from "next/link";
import { notFound } from "next/navigation";
import { TopicInboxShell } from "@/components/topic-inbox-shell";
import { RouterTopicEmptyStateForm, RouterTopicQuickStartForm } from "@/components/router-topic-forms";
import { getViewerActor, requireWorkspaceAccess } from "@/lib/auth/guards";
import { getTopicDetailReadModel, getTopicInboxShellReadModel } from "@/lib/data/read-models";
import { mapTopicDetailToActiveTopic, mapTopicRowToSummary } from "@/lib/topic-shell";

export default async function TopicPage({
  params,
  searchParams,
}: {
  params: Promise<{ topicId: string }>;
  searchParams: Promise<{
    q?: string;
    filters?: string;
    composeOutcome?: string;
    composeTaskId?: string;
    composeMessageId?: string;
    routeOutcome?: string;
    routeReason?: string;
    routeAlias?: string;
  }>;
}) {
  const { topicId } = await params;
  const paramsState = await searchParams;
  await requireWorkspaceAccess();
  const actor = await getViewerActor();
  const [topicDetail, inbox] = await Promise.all([
    getTopicDetailReadModel(topicId, actor),
    getTopicInboxShellReadModel(actor),
  ]);

  if (!topicDetail) {
    notFound();
  }

  return (
    <TopicInboxShell
      topics={inbox.topics.map(mapTopicRowToSummary)}
      selectedTopicId={topicDetail.topic.id}
      inboxHref={buildInboxHref("/", paramsState)}
      newTopicHref={buildInboxHref("/", paramsState)}
      activeTopic={
        {
          ...mapTopicDetailToActiveTopic(topicDetail, {
            descriptionMode: "goal-and-constraints",
            liveUpdates: true,
            composerPlaceholder:
              "Continue the thread, clarify the work, or ask for another specialist.",
            composerHelperText: "Every message becomes part of the topic timeline.",
          }),
          routeNotice: buildTopicNotice(paramsState),
        }
      }
      emptyState={<RouterTopicEmptyStateForm />}
      newTopicSlot={<RouterTopicQuickStartForm />}
    />
  );
}

function buildTopicNotice(params: {
  composeOutcome?: string;
  composeTaskId?: string;
  composeMessageId?: string;
  routeOutcome?: string;
  routeReason?: string;
  routeAlias?: string;
}) {
  if (params.composeOutcome) {
    const isQueuedTask = params.composeOutcome === "queued-task";

    return (
      <div className="rounded-[16px] border border-emerald-300/18 bg-emerald-300/8 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-100">
            {isQueuedTask ? "Message sent · Task queued" : "Message sent"}
          </span>
          {params.composeTaskId ? (
            <Link
              href={`/tasks/${params.composeTaskId}`}
              className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[10px] font-medium text-white/75 transition hover:border-white/20 hover:bg-white/8"
            >
              Open task
            </Link>
          ) : null}
          {params.composeMessageId ? (
            <Link
              href={`#message-${params.composeMessageId}`}
              className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[10px] font-medium text-white/75 transition hover:border-white/20 hover:bg-white/8"
            >
              Jump to message
            </Link>
          ) : null}
        </div>
        <p className="mt-1.5 text-[12px] leading-5 text-emerald-50/80">
          {isQueuedTask
            ? "Crewmate saved your message in this topic and queued the next run."
            : "Crewmate saved your message in this topic timeline."}
        </p>
      </div>
    );
  }

  if (!params.routeOutcome && !params.routeReason && !params.routeAlias) {
    return undefined;
  }

  const outcomeLabel =
    params.routeOutcome === "new-topic"
      ? "Started from Inbox"
      : params.routeOutcome === "confirmed-topic"
        ? "Confirmed in Inbox"
        : "Routed from Inbox";

  const summary =
    params.routeOutcome === "new-topic"
      ? "Crewmate opened a new topic for this request and dropped you into the working thread."
      : params.routeOutcome === "confirmed-topic"
        ? "Crewmate resumed work here after you confirmed the correct thread."
        : "Crewmate matched this request to an existing topic and handed the work off here.";

  return (
    <div className="rounded-[16px] border border-cyan-300/18 bg-cyan-300/8 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-100">
          {outcomeLabel}
        </span>
        {params.routeAlias ? (
          <span className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[10px] font-medium text-white/70">
            Alias · {params.routeAlias}
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 text-[12px] leading-5 text-cyan-50/80">{summary}</p>
      {params.routeReason ? <p className="mt-1.5 text-[12px] leading-5 text-cyan-50/80">{params.routeReason}</p> : null}
    </div>
  );
}

function buildInboxHref(
  pathname: string,
  searchParams: {
    q?: string;
    filters?: string;
  },
) {
  const nextParams = new URLSearchParams();

  if (searchParams.q?.trim()) {
    nextParams.set("q", searchParams.q.trim());
  }

  if (searchParams.filters?.trim()) {
    nextParams.set("filters", searchParams.filters.trim());
  }

  const query = nextParams.toString();
  return query ? `${pathname}?${query}` : pathname;
}

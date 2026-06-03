import { redirect } from "next/navigation";
import { InboxRouterPane, InboxSidebarPane } from "@/components/inbox-router-pane";
import { TopicInboxShell } from "@/components/topic-inbox-shell";
import { RouterTopicQuickStartForm } from "@/components/router-topic-forms";
import { getViewerAccessState, getViewerActor } from "@/lib/auth/guards";
import { getTopicInboxShellReadModel } from "@/lib/data/read-models";
import { mapTopicRowToSummary } from "@/lib/topic-shell";

type RouteCandidateExplanation = {
  topicId: string;
  matchedAlias?: string;
  exactTitleHit?: boolean;
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    filters?: string;
    draft?: string;
    routeCandidates?: string;
    routeCandidateMeta?: string;
    routeReason?: string;
    suggestedTitle?: string;
  }>;
}) {
  const params = await searchParams;
  const access = await getViewerAccessState();

  if (access.isSignedIn && !access.hasAccess) {
    redirect("/access");
  }

  const actor = await getViewerActor();
  const { topics } = await getTopicInboxShellReadModel(actor);
  const topicSummaries = topics.map(mapTopicRowToSummary);
  const candidateExplanations = parseRouteCandidateMeta(params.routeCandidateMeta);
  const candidateIds = new Set(
    (params.routeCandidates || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
  const candidateTopics = topicSummaries.filter((topic) => candidateIds.has(topic.id));

  return (
    <TopicInboxShell
      topics={topicSummaries}
      selectedTopicId={undefined}
      inboxHref={buildInboxHref("/", params)}
      isInboxSelected
      newTopicHref={buildInboxHref("/", params)}
      activeTopic={null}
      inboxPanel={
        <InboxRouterPane
          initialText={params.draft}
          routeReason={params.routeReason}
          candidateTopics={candidateTopics}
          candidateExplanations={candidateExplanations}
          suggestedTitle={params.suggestedTitle}
        />
      }
      inboxSidebar={<InboxSidebarPane routeReason={params.routeReason} />}
      newTopicSlot={<RouterTopicQuickStartForm />}
    />
  );
}

function parseRouteCandidateMeta(raw?: string): RouteCandidateExplanation[] {
  if (!raw?.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as unknown;

    if (!Array.isArray(parsed)) {
      return [];
    }

    const items: RouteCandidateExplanation[] = [];

    for (const item of parsed) {
      if (!item || typeof item !== "object") {
        continue;
      }

      const topicId = "topicId" in item && typeof item.topicId === "string" ? item.topicId.trim() : "";
      if (!topicId) {
        continue;
      }

      items.push({
        topicId,
        matchedAlias: "matchedAlias" in item && typeof item.matchedAlias === "string" ? item.matchedAlias : undefined,
        exactTitleHit: "exactTitleHit" in item && item.exactTitleHit === true ? true : undefined,
      });
    }

    return items;
  } catch {
    return [];
  }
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

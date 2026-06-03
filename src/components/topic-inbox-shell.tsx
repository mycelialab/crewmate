import type { ReactNode } from "react";
import { TopicArtifactsPane } from "@/components/topic-artifacts-pane";
import type { ArtifactParticipant, TopicArtifacts } from "@/lib/data/read-models";
import { TopicInboxToolbar } from "@/components/topic-inbox-toolbar";
import { TopicListPane, type TopicSummary } from "@/components/topic-list-pane";
import { TopicThreadPane, type MessageEntry } from "@/components/topic-thread-pane";
import { isClerkActive, isPublicSignupEnabled } from "@/lib/env";

export type ActiveTopic = {
  id: string;
  title: string;
  leadBotName: string;
  participants: ArtifactParticipant[];
  contextTopics?: Array<Pick<TopicSummary, "id" | "title" | "leadBotName" | "preview">>;
  description?: string;
  messages: MessageEntry[];
  artifacts: TopicArtifacts;
  headerMeta?: ReactNode;
  headerEditor?: ReactNode;
  routeNotice?: ReactNode;
  composer?: ReactNode;
};

export function TopicInboxShell({
  topics,
  selectedTopicId,
  inboxHref,
  isInboxSelected = false,
  newTopicHref,
  activeTopic,
  inboxPanel,
  inboxSidebar,
  emptyState,
  newTopicSlot,
}: {
  topics: TopicSummary[];
  selectedTopicId?: string;
  inboxHref: string;
  isInboxSelected?: boolean;
  newTopicHref: string;
  activeTopic?: ActiveTopic | null;
  inboxPanel?: ReactNode;
  inboxSidebar?: ReactNode;
  emptyState?: ReactNode;
  newTopicSlot?: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--panel)] shadow-[0_28px_100px_rgba(0,0,0,0.2)] backdrop-blur-xl">
      <TopicInboxToolbar
        newTopicHref={newTopicHref}
        newTopicSlot={newTopicSlot}
        clerkEnabled={isClerkActive}
        publicSignupEnabled={isPublicSignupEnabled}
      />
      <div className="grid gap-px bg-[var(--border)] lg:grid-cols-[360px_minmax(0,1fr)] 2xl:grid-cols-[360px_minmax(0,1fr)_272px]">
        <aside
          id="topic-list-rail"
          className="order-2 min-h-0 max-h-[min(48rem,72svh)] overflow-y-auto bg-[var(--panel)] p-2 lg:order-1 lg:max-h-[calc(100vh-7.25rem)] 2xl:min-h-[calc(100vh-7.25rem)]"
        >
          <TopicListPane
            topics={topics}
            selectedTopicId={selectedTopicId}
            inboxHref={inboxHref}
            isInboxSelected={isInboxSelected}
          />
        </aside>

        <section className="order-1 min-h-0 min-w-0 bg-[var(--background-strong)] p-3 sm:p-3.5 lg:order-2 2xl:overflow-hidden 2xl:min-h-[calc(100vh-7.25rem)] 2xl:max-h-[calc(100vh-7.25rem)]">
          {activeTopic ? (
            <>
              <div className="mb-4 flex flex-wrap gap-2 lg:hidden">
                <RailShortcut href="#topic-list-rail" label="Topics" />
                <RailShortcut href="#topic-artifacts-rail" label="Artifacts" />
              </div>
              <TopicThreadPane
                topicTitle={activeTopic.title}
                leadBotName={activeTopic.leadBotName}
                participants={activeTopic.participants}
                description={activeTopic.description}
                messages={activeTopic.messages}
                headerMeta={activeTopic.headerMeta}
                headerEditor={activeTopic.headerEditor}
                routeNotice={activeTopic.routeNotice}
                composer={activeTopic.composer}
              />
            </>
          ) : inboxPanel ? (
            <>
              <div className="mb-4 flex flex-wrap gap-2 lg:hidden">
                <RailShortcut href="#topic-list-rail" label="Topics" />
                <RailShortcut href="#topic-artifacts-rail" label="Inbox" />
              </div>
              {inboxPanel}
            </>
          ) : (
            <div className="flex h-full min-h-[52svh] items-center justify-center 2xl:min-h-[560px]">
              {emptyState ?? (
                <div className="flex w-full max-w-3xl flex-col items-center justify-center rounded-[32px] border border-dashed border-[var(--border)] bg-[var(--panel)] px-6 py-10 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-[24px] border border-[var(--border)] bg-[var(--background-strong)]">
                    <span className="h-3 w-3 rounded-full bg-[var(--accent)] shadow-[0_0_16px_rgba(249,115,22,0.75)]" />
                  </div>
                  <p className="mt-4 text-sm font-medium text-[var(--muted)]">No topic selected</p>
                  <p className="mt-2 max-w-md text-sm leading-6 text-[var(--muted)]">
                    Select a conversation from the left to open the thread.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        <aside
          id="topic-artifacts-rail"
          className="order-3 min-h-0 bg-[var(--panel)] p-2 lg:col-span-2 2xl:col-span-1 2xl:max-h-[calc(100vh-7.25rem)] 2xl:min-h-[calc(100vh-7.25rem)] 2xl:overflow-y-auto"
        >
          {activeTopic ? (
            <TopicArtifactsPane
              topicId={activeTopic.id}
              topicTitle={activeTopic.title}
              contextTopics={activeTopic.contextTopics}
              artifacts={activeTopic.artifacts}
            />
          ) : inboxSidebar ? (
            inboxSidebar
          ) : (
            <div className="flex h-full min-h-[52svh] items-center justify-center rounded-[24px] border border-dashed border-[var(--border)] bg-[var(--panel)] px-4 py-6 2xl:min-h-[calc(100vh-10rem)]">
              <div className="max-w-xs text-center">
                <div className="mx-auto h-12 w-12 rounded-[20px] border border-[var(--border)] bg-[var(--background-strong)]" />
                <p className="mt-4 text-sm font-medium text-[var(--muted)]">No topic open</p>
                <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                  The conversation canvas stays quiet until you select a thread.
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function RailShortcut({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--foreground)] transition hover:bg-[var(--panel-strong)]"
    >
      {label}
    </a>
  );
}

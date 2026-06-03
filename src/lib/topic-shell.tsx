import { Fragment } from "react";
import { StatusPill } from "@/components/status-pill";
import { TopicLiveUpdates } from "@/components/topic-live-updates";
import { type ActiveTopic } from "@/components/topic-inbox-shell";
import { RouterTopicComposer, TopicHeaderEditor } from "@/components/router-topic-forms";
import { type TopicRow, type getTopicDetailReadModel } from "@/lib/data/read-models";

type TopicDetail = NonNullable<Awaited<ReturnType<typeof getTopicDetailReadModel>>>;

export function mapTopicRowToSummary(topic: TopicRow) {
  return {
    id: topic.id,
    title: topic.title,
    leadBotName: topic.leadBotName,
    preview: topic.preview,
    lastActivityLabel: formatActivityLabel(topic.lastActivityAt),
    status: topic.status,
    inboxSection: topic.inboxSection,
    unreadCount: topic.unreadCount,
    hasRunningTask: topic.hasRunningTask,
    href: `/topics/${topic.id}`,
  };
}

export function mapTopicDetailToActiveTopic(
  topicDetail: TopicDetail,
  options?: {
    descriptionMode?: "goal" | "goal-and-constraints";
    liveUpdates?: boolean;
    composerPlaceholder?: string;
    composerHelperText?: string;
  },
): ActiveTopic {
  const messagePreviewById = new Map(
    topicDetail.messages.map((message) => [
      message.id,
      "text" in message && typeof message.text === "string" ? message.text : "",
    ]),
  );
  const timelineMessages = [
    ...topicDetail.messages.map((message) => {
      if (message.kind === "system") {
        return {
          id: message.id,
          kind: "system" as const,
          text: message.text,
          meta: message.meta,
          event: "event" in message ? message.event : undefined,
          referenceTopicId: "referenceTopicId" in message ? message.referenceTopicId : undefined,
          referenceTopicTitle: "referenceTopicTitle" in message ? message.referenceTopicTitle : undefined,
          contextType: "contextType" in message ? message.contextType : undefined,
          contextDecision:
            "contextStatus" in message
              ? normalizeContextDecision((message as { contextStatus?: string }).contextStatus)
              : undefined,
        };
      }

      if (message.kind === "delegation") {
        return {
          id: message.id,
          kind: "delegation" as const,
          actor: `${message.sourceBot} -> ${message.targetBot}`,
          text: message.task,
          meta: message.update,
          detail: `${message.status} · ${message.elapsed}`,
          status: normalizeThreadStatus(message.status),
        };
      }

      return {
        id: message.id,
        kind: message.kind,
        actor: message.actor,
        text: message.text,
        replyToMessageId: "replyToMessageId" in message ? message.replyToMessageId : undefined,
        replyToPreview:
          "replyToMessageId" in message && message.replyToMessageId
            ? compactMessagePreview(messagePreviewById.get(message.replyToMessageId))
            : undefined,
        quoteMessageId: "quoteMessageId" in message ? message.quoteMessageId : undefined,
        quotePreview:
          "quoteMessageId" in message && message.quoteMessageId
            ? compactMessagePreview(messagePreviewById.get(message.quoteMessageId))
            : undefined,
      };
    }),
    ...topicDetail.taskRuns.map((task) => ({
      id: `task-${task.id}`,
      kind: "task" as const,
      taskRunId: task.id,
      actor: describeTaskActor(task),
      text: task.title,
      meta: task.update,
      detail: task.elapsed,
      status: task.status,
      chips: [
        getOptionalNumber(task, "toolEventCount") ? `${getOptionalNumber(task, "toolEventCount")} tool events` : null,
        getOptionalNumber(task, "toolFailureCount") ? `${getOptionalNumber(task, "toolFailureCount")} failures` : null,
        ...getOptionalStringArray(task, "toolNames").slice(0, 2),
      ].filter((chip): chip is string => Boolean(chip)),
    })),
  ];

  const description =
    options?.descriptionMode === "goal-and-constraints"
      ? `${topicDetail.topic.goal} ${topicDetail.topic.constraints ? `• ${topicDetail.topic.constraints}` : ""}`
      : topicDetail.topic.goal;

  const headerMeta = (
    <Fragment>
      <StatusPill status={topicDetail.topic.status} />
      {options?.liveUpdates ? <TopicLiveUpdates topicId={topicDetail.topic.id} /> : null}
    </Fragment>
  );

  return {
    id: topicDetail.topic.id,
    title: topicDetail.topic.title,
    leadBotName: topicDetail.bot.name,
    contextTopics: topicDetail.attachableTopics,
    participants: topicDetail.artifacts.participants,
    description,
    messages: timelineMessages,
    artifacts: {
      taskCards: topicDetail.artifacts.taskCards.map((task) => ({
        id: task.id,
        title: task.title,
        status: task.status,
        summary: task.summary,
        updatedLabel: task.startedAt ? `${formatActivityLabel(task.startedAt)} started` : undefined,
        startedAt: task.startedAt,
        finishedAt: task.finishedAt,
      })),
      references: topicDetail.artifacts.references,
      files: topicDetail.artifacts.files,
      routingAliases: topicDetail.artifacts.routingAliases,
      attachedContext: topicDetail.artifacts.attachedContext,
      participants: topicDetail.artifacts.participants,
    },
    headerMeta,
    headerEditor: (
      <TopicHeaderEditor
        topicId={topicDetail.topic.id}
        title={topicDetail.topic.title}
        goal={topicDetail.topic.goal}
        constraints={topicDetail.topic.constraints}
        lifecycleStatus={topicDetail.topic.lifecycleStatus}
      />
    ),
    composer: (
      <RouterTopicComposer
        botName={topicDetail.bot.name}
        topicId={topicDetail.topic.id}
        helperText={options?.composerHelperText ?? "Send the next instruction into this topic."}
        placeholder={
          options?.composerPlaceholder ??
          "Ask for the next move, clarify the job, or route this topic to another specialist."
        }
      />
    ),
  };
}

function compactMessagePreview(text?: string) {
  if (!text) {
    return undefined;
  }

  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length > 120 ? `${normalized.slice(0, 117)}...` : normalized;
}

function normalizeContextDecision(status?: string) {
  if (status === "pending") {
    return "pending" as const;
  }

  if (status === "rejected") {
    return "rejected" as const;
  }

  if (status === "approved") {
    return "accepted" as const;
  }

  return undefined;
}

function describeTaskActor(task: TopicDetail["taskRuns"][number]) {
  if (task.targetBotId) {
    return `Delegated task · ${task.sourceBotId.slice(0, 8)} -> ${task.targetBotId.slice(0, 8)}`;
  }

  return `Router execution · ${task.sourceBotId.slice(0, 8)}`;
}

function normalizeThreadStatus(status: string) {
  if (status.toLowerCase().includes("wait")) {
    return "waiting" as const;
  }

  if (status.toLowerCase().includes("fail") || status.toLowerCase().includes("cancel")) {
    return "failed" as const;
  }

  if (status.toLowerCase().includes("done") || status.toLowerCase().includes("complete")) {
    return "done" as const;
  }

  return "running" as const;
}

function getOptionalNumber(value: unknown, key: string) {
  if (typeof value === "object" && value && key in value) {
    const candidate = (value as Record<string, unknown>)[key];
    return typeof candidate === "number" ? candidate : 0;
  }

  return 0;
}

function getOptionalStringArray(value: unknown, key: string) {
  if (typeof value === "object" && value && key in value) {
    const candidate = (value as Record<string, unknown>)[key];
    return Array.isArray(candidate) ? candidate.filter((item): item is string => typeof item === "string") : [];
  }

  return [];
}

function formatActivityLabel(date: Date | null) {
  if (!date) {
    return "Recently";
  }

  const deltaMs = Date.now() - date.getTime();
  const deltaMinutes = Math.max(1, Math.round(deltaMs / (1000 * 60)));

  if (deltaMinutes < 60) {
    return `${deltaMinutes}m ago`;
  }

  const deltaHours = Math.round(deltaMinutes / 60);
  if (deltaHours < 24) {
    return `${deltaHours}h ago`;
  }

  const deltaDays = Math.round(deltaHours / 24);
  return `${deltaDays}d ago`;
}

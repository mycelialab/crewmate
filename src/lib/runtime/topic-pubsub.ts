import { getSqlClient } from "@/lib/db/client";

const topicChannel = "topic_stream";

export type TopicNotificationPayload =
  | {
      kind: "message";
      id: string;
      createdAt: string;
      topicId: string;
      actorType: string;
      actorBotId: string | null;
      messageType: string;
      contentMarkdown: string;
      metadata: unknown;
    }
  | {
      kind: "task_event";
      id: string;
      createdAt: string;
      topicId: string;
      taskRunId: string;
      eventType: string;
      payload: unknown;
    };

export async function publishTopicMessage(input: {
  id: string;
  createdAt: Date;
  topicId: string;
  actorType: string;
  actorBotId: string | null;
  messageType: string;
  contentMarkdown: string;
  metadata: unknown;
}) {
  await publishTopicNotification({
    kind: "message",
    id: input.id,
    createdAt: input.createdAt.toISOString(),
    topicId: input.topicId,
    actorType: input.actorType,
    actorBotId: input.actorBotId,
    messageType: input.messageType,
    contentMarkdown: input.contentMarkdown,
    metadata: input.metadata,
  });
}

export async function publishTaskEvent(input: {
  id: string;
  createdAt: Date;
  topicId: string;
  taskRunId: string;
  eventType: string;
  payload: unknown;
}) {
  await publishTopicNotification({
    kind: "task_event",
    id: input.id,
    createdAt: input.createdAt.toISOString(),
    topicId: input.topicId,
    taskRunId: input.taskRunId,
    eventType: input.eventType,
    payload: input.payload,
  });
}

export async function listenForTopicNotifications(
  onnotify: (payload: TopicNotificationPayload) => void | Promise<void>,
  onlisten?: () => void | Promise<void>,
) {
  const sql = getSqlClient();

  if (!sql) {
    throw new Error("Database unavailable");
  }

  return sql.listen(
    topicChannel,
    (rawPayload) => {
      const payload = parseTopicNotificationPayload(rawPayload);

      if (payload) {
        void onnotify(payload);
      }
    },
    () => {
      if (onlisten) {
        void onlisten();
      }
    },
  );
}

function parseTopicNotificationPayload(value: string) {
  try {
    return JSON.parse(value) as TopicNotificationPayload;
  } catch {
    return null;
  }
}

async function publishTopicNotification(payload: TopicNotificationPayload) {
  const sql = getSqlClient();

  if (!sql) {
    return;
  }

  await sql.notify(topicChannel, JSON.stringify(payload));
}

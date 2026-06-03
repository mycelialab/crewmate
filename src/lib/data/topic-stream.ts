import { asc, eq, inArray } from "drizzle-orm";
import { type ViewerActor } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  messages,
  taskEvents,
  taskRuns,
  topics,
  bots,
  users,
} from "@/lib/db/schema";

export type TopicStreamEntry =
  | {
      kind: "message";
      id: string;
      createdAt: Date;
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
      createdAt: Date;
      topicId: string;
      taskRunId: string;
      eventType: string;
      payload: unknown;
    };

export type TopicStreamSnapshot = {
  topicId: string;
  topicTitle: string;
  botId: string;
  botName: string;
  latestCursor: string | null;
  entryCount: number;
};

export async function getTopicStreamSnapshot(topicId: string) {
  const db = getDb();

  if (!db) {
    return null;
  }

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, topicId),
  });

  if (!topic) {
    return null;
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot) {
    return null;
  }

  const entries = await listTopicStreamEntries(topicId);

  return {
    topicId: topic.id,
    topicTitle: topic.title,
    botId: bot.id,
    botName: bot.name,
    latestCursor: entries.length ? encodeTopicStreamCursor(entries[entries.length - 1]) : null,
    entryCount: entries.length,
  } satisfies TopicStreamSnapshot;
}

export async function getScopedTopicStreamSnapshot(topicId: string, actor?: ViewerActor | null) {
  const db = getDb();

  if (!db) {
    return null;
  }

  const viewer = await resolveViewerUser(actor);

  if (!viewer) {
    return null;
  }

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, topicId),
  });

  if (!topic) {
    return null;
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || bot.userId !== viewer.id) {
    return null;
  }

  const entries = await listTopicStreamEntries(topicId);

  return {
    topicId: topic.id,
    topicTitle: topic.title,
    botId: bot.id,
    botName: bot.name,
    latestCursor: entries.length ? encodeTopicStreamCursor(entries[entries.length - 1]) : null,
    entryCount: entries.length,
  } satisfies TopicStreamSnapshot;
}

export async function listTopicStreamEntries(topicId: string) {
  const db = getDb();

  if (!db) {
    return [];
  }

  const [messageRows, topicTaskRuns] = await Promise.all([
    db
      .select({
        id: messages.id,
        createdAt: messages.createdAt,
        topicId: messages.topicId,
        actorType: messages.actorType,
        actorBotId: messages.actorBotId,
        messageType: messages.messageType,
        contentMarkdown: messages.contentMarkdown,
        metadata: messages.metadata,
      })
      .from(messages)
      .where(eq(messages.topicId, topicId))
      .orderBy(asc(messages.createdAt), asc(messages.id)),
    db
      .select({
        id: taskRuns.id,
      })
      .from(taskRuns)
      .where(eq(taskRuns.topicId, topicId))
      .orderBy(asc(taskRuns.startedAt), asc(taskRuns.id)),
  ]);

  const taskRunIds = topicTaskRuns.map((row) => row.id);

  const taskEventRows = taskRunIds.length
    ? await db
        .select({
          id: taskEvents.id,
          createdAt: taskEvents.createdAt,
          taskRunId: taskEvents.taskRunId,
          eventType: taskEvents.eventType,
          payload: taskEvents.payload,
        })
        .from(taskEvents)
        .where(inArray(taskEvents.taskRunId, taskRunIds))
        .orderBy(asc(taskEvents.createdAt), asc(taskEvents.id))
    : [];

  const entries: TopicStreamEntry[] = [
    ...messageRows.map((row) => ({
      kind: "message" as const,
      ...row,
    })),
    ...taskEventRows.map((row) => ({
      kind: "task_event" as const,
      ...row,
      topicId,
    })),
  ];

  entries.sort(compareTopicStreamEntries);

  return entries;
}

export function encodeTopicStreamCursor(entry: TopicStreamEntry) {
  return `${entry.createdAt.getTime()}:${entry.id}`;
}

export function decodeTopicStreamCursor(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const [timestamp, ...idParts] = value.split(":");
  const parsedTimestamp = Number(timestamp);
  const parsedId = idParts.join(":");

  if (!Number.isFinite(parsedTimestamp) || !parsedId) {
    return null;
  }

  return {
    timestamp: parsedTimestamp,
    id: parsedId,
  };
}

export function isEntryAfterCursor(
  entry: TopicStreamEntry,
  cursor: { timestamp: number; id: string } | null,
) {
  if (!cursor) {
    return true;
  }

  const entryTimestamp = entry.createdAt.getTime();

  if (entryTimestamp > cursor.timestamp) {
    return true;
  }

  if (entryTimestamp < cursor.timestamp) {
    return false;
  }

  return entry.id > cursor.id;
}

export function getLatestTopicStreamCursor(entries: TopicStreamEntry[]) {
  if (!entries.length) {
    return null;
  }

  return encodeTopicStreamCursor(entries[entries.length - 1]);
}

function compareTopicStreamEntries(a: TopicStreamEntry, b: TopicStreamEntry) {
  const timeDelta = a.createdAt.getTime() - b.createdAt.getTime();

  if (timeDelta !== 0) {
    return timeDelta;
  }

  if (a.kind !== b.kind) {
    return a.kind === "message" ? -1 : 1;
  }

  return a.id.localeCompare(b.id);
}

async function resolveViewerUser(actor?: ViewerActor | null) {
  const db = getDb();

  if (!db || !actor) {
    return null;
  }

  try {
    return await db.query.users.findFirst({
      where: eq(users.externalAuthId, actor.externalAuthId),
    });
  } catch (error) {
    if (isMissingUserRoleColumnError(error)) {
      return null;
    }

    throw error;
  }
}

function isMissingUserRoleColumnError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const cause =
    "cause" in error && error.cause && typeof error.cause === "object"
      ? error.cause
      : error;

  return "code" in cause && cause.code === "42703";
}

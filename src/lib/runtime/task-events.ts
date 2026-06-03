import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { taskEvents, taskRuns } from "@/lib/db/schema";
import { publishTaskEvent } from "@/lib/runtime/topic-pubsub";

type TaskEventPayload = Record<string, unknown>;

export async function createTaskEventRecord(input: {
  taskRunId: string;
  eventType: string;
  payload?: TaskEventPayload;
}) {
  const db = getDb();

  if (!db) {
    return null;
  }

  const [event] = await db
    .insert(taskEvents)
    .values({
      taskRunId: input.taskRunId,
      eventType: input.eventType,
      payload: input.payload ?? {},
    })
    .returning();

  const taskRun = await db.query.taskRuns.findFirst({
    where: eq(taskRuns.id, input.taskRunId),
  });

  if (taskRun) {
    await publishTaskEvent({
      id: event.id,
      createdAt: event.createdAt,
      topicId: taskRun.topicId,
      taskRunId: event.taskRunId,
      eventType: event.eventType,
      payload: event.payload,
    });
  }

  return event;
}

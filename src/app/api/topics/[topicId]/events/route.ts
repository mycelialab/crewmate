import { NextResponse } from "next/server";
import { getViewerAccessState, getViewerActor } from "@/lib/auth/guards";
import {
  decodeTopicStreamCursor,
  getScopedTopicStreamSnapshot,
  isEntryAfterCursor,
  listTopicStreamEntries,
  type TopicStreamEntry,
} from "@/lib/data/topic-stream";
import { listenForTopicNotifications, type TopicNotificationPayload } from "@/lib/runtime/topic-pubsub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const encoder = new TextEncoder();
const heartbeatIntervalMs = 15000;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ topicId: string }> },
) {
  const access = await getViewerAccessState();
  if (!access.hasAccess) {
    return NextResponse.json({ error: access.isSignedIn ? "Forbidden" : "Unauthorized" }, { status: access.isSignedIn ? 403 : 401 });
  }
  const { topicId } = await params;
  const actor = await getViewerActor();
  const snapshot = await getScopedTopicStreamSnapshot(topicId, actor);

  if (!snapshot) {
    return NextResponse.json({ error: "Topic not found" }, { status: 404 });
  }

  const initialCursor =
    decodeTopicStreamCursor(request.headers.get("last-event-id")) ??
    decodeTopicStreamCursor(new URL(request.url).searchParams.get("cursor"));

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const abortController = new AbortController();
      let closed = false;
      const send = (chunk: string) => {
        if (!closed) {
          controller.enqueue(encoder.encode(chunk));
        }
      };
      const sendEvent = (event: string, data: unknown, id?: string) => {
        if (closed) {
          return;
        }

        if (id) {
          send(`id: ${id}\n`);
        }

        send(`event: ${event}\n`);
        send(`data: ${JSON.stringify(data)}\n\n`);
      };
      const sendComment = (comment: string) => {
        send(`: ${comment}\n\n`);
      };

      request.signal.addEventListener("abort", () => {
        abortController.abort();
      });

      void (async () => {
        let listener: Awaited<ReturnType<typeof listenForTopicNotifications>> | null = null;

        try {
          send("retry: 2000\n\n");

          let cursor = initialCursor;
          let lastHeartbeat = Date.now();

          sendEvent(
            "topic.snapshot",
            {
              topicId: snapshot.topicId,
              topicTitle: snapshot.topicTitle,
              botId: snapshot.botId,
              botName: snapshot.botName,
              entryCount: snapshot.entryCount,
              latestCursor: snapshot.latestCursor,
            },
            snapshot.latestCursor ?? undefined,
          );

          if (snapshot.latestCursor && !cursor) {
            cursor = decodeTopicStreamCursor(snapshot.latestCursor);
          }

          listener = await listenForTopicNotifications(
            async (payload) => {
              if (closed || abortController.signal.aborted || payload.topicId !== topicId) {
                return;
              }

              const entry = formatPayloadAsEntry(payload);

              if (!isEntryAfterCursor(entry, cursor)) {
                return;
              }

              const nextCursor = formatTopicStreamCursor(entry);

              sendEvent(
                entry.kind === "message" ? "message" : "task-event",
                formatTopicStreamEntry(entry),
                nextCursor,
              );

              cursor = decodeTopicStreamCursor(nextCursor);
              lastHeartbeat = Date.now();
            },
            async () => {
              const entries = await listTopicStreamEntries(topicId);
              const freshEntries = entries.filter((entry) => isEntryAfterCursor(entry, cursor));

              for (const entry of freshEntries) {
                const nextCursor = formatTopicStreamCursor(entry);

                sendEvent(
                  entry.kind === "message" ? "message" : "task-event",
                  formatTopicStreamEntry(entry),
                  nextCursor,
                );

                cursor = decodeTopicStreamCursor(nextCursor);
                lastHeartbeat = Date.now();
              }
            },
          );

          while (!abortController.signal.aborted) {
            if (closed) {
              break;
            }

            if (Date.now() - lastHeartbeat >= heartbeatIntervalMs) {
              sendComment("keep-alive");
              lastHeartbeat = Date.now();
            }

            await sleep(1000);
          }
        } catch (error) {
          if (!closed) {
            sendEvent("topic.error", {
              message: error instanceof Error ? error.message : "Unknown SSE stream error.",
            });
          }
        } finally {
          if (listener) {
            await listener.unlisten();
          }

          if (!closed) {
            closed = true;
            controller.close();
          }
        }
      })();
    },
    cancel() {
      // The request signal closes the stream; no extra cleanup is needed here.
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

function formatTopicStreamEntry(entry: TopicStreamEntry) {
  if (entry.kind === "message") {
    return {
      kind: entry.kind,
      id: entry.id,
      createdAt: entry.createdAt.toISOString(),
      topicId: entry.topicId,
      actorType: entry.actorType,
      actorBotId: entry.actorBotId,
      messageType: entry.messageType,
      contentMarkdown: entry.contentMarkdown,
      metadata: entry.metadata,
    };
  }

  return {
    kind: entry.kind,
    id: entry.id,
    createdAt: entry.createdAt.toISOString(),
    topicId: entry.topicId,
    taskRunId: entry.taskRunId,
    eventType: entry.eventType,
    payload: entry.payload,
  };
}

function formatTopicStreamCursor(entry: TopicStreamEntry) {
  return `${entry.createdAt.getTime()}:${entry.id}`;
}

function formatPayloadAsEntry(payload: TopicNotificationPayload): TopicStreamEntry {
  if (payload.kind === "message") {
    return {
      ...payload,
      kind: "message",
      createdAt: new Date(payload.createdAt),
    };
  }

  return {
    ...payload,
    kind: "task_event",
    createdAt: new Date(payload.createdAt),
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

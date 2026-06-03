"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "offline";

export function TopicLiveUpdates({ topicId }: { topicId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const source = new EventSource(`/api/topics/${topicId}/events`);
    let closed = false;

    const scheduleRefresh = () => {
      if (refreshTimer.current) {
        clearTimeout(refreshTimer.current);
      }

      refreshTimer.current = setTimeout(() => {
        startTransition(() => {
          router.refresh();
        });
      }, 150);
    };

    const handleStreamEvent = (event: MessageEvent) => {
      if (closed) {
        return;
      }

      if (event.data) {
        try {
          const payload = JSON.parse(event.data) as { kind?: string; type?: string };
          if (payload.kind === "heartbeat" || payload.type === "heartbeat") {
            return;
          }
        } catch {
          // Ignore malformed payloads and still refresh.
        }
      }

      scheduleRefresh();
    };

    source.addEventListener("open", () => {
      if (!closed) {
        setStatus("connected");
      }
    });

    source.addEventListener("message", handleStreamEvent);
    source.addEventListener("topic-update", handleStreamEvent);
    source.addEventListener("task-event", handleStreamEvent);
    source.addEventListener("task-run", handleStreamEvent);

    source.onerror = () => {
      if (!closed) {
        setStatus("reconnecting");
      }
    };

    return () => {
      closed = true;
      source.close();

      if (refreshTimer.current) {
        clearTimeout(refreshTimer.current);
        refreshTimer.current = null;
      }
    };
  }, [router, topicId]);

  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-xs font-medium text-white/65">
      <span
        className={`h-2 w-2 rounded-full ${
          status === "connected"
            ? "bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.8)]"
            : status === "reconnecting"
              ? "bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.65)]"
              : "bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.65)]"
        }`}
      />
      <span>
        Live updates {status === "connected" ? "on" : status === "reconnecting" ? "reconnecting" : "connecting"}
      </span>
    </div>
  );
}

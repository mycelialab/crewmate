"use client";

import type { ReactNode } from "react";
import { startTransition, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AuthControls } from "@/components/auth-controls";
import { ThemeToggle } from "@/components/theme-toggle";

export function TopicInboxToolbar({
  newTopicHref,
  newTopicSlot,
  clerkEnabled,
  publicSignupEnabled,
}: {
  newTopicHref: string;
  newTopicSlot?: ReactNode;
  clerkEnabled: boolean;
  publicSignupEnabled: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const [queryInput, setQueryInput] = useState(query);

  useEffect(() => {
    setQueryInput(query);
  }, [query]);

  return (
    <div className="border-b border-[var(--border)] bg-[var(--panel)] px-3 py-2.5">
      <div className="grid grid-cols-[1fr_minmax(0,760px)_1fr] items-center gap-2">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold tracking-tight text-[var(--foreground)] sm:text-xl">Crewmate</p>
        </div>
        <div className="flex min-w-0 items-center justify-center gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Search topics</span>
            <div className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-2">
              <span className="text-[10px] uppercase tracking-[0.16em] text-[var(--muted)]">Search</span>
              <input
                value={queryInput}
                onChange={(event) => {
                  const nextQuery = event.target.value;
                  setQueryInput(nextQuery);
                  updateInboxQuery(router, pathname, nextQuery, searchParams);
                }}
                placeholder="Search topics"
                className="w-full bg-transparent text-[13px] text-[var(--foreground)] outline-none placeholder:text-[var(--muted)]"
              />
              {queryInput ? (
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput("");
                    updateInboxQuery(router, pathname, "", searchParams);
                  }}
                  className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </label>
          <div className="shrink-0">
            {newTopicSlot ?? (
              <a
                href={newTopicHref}
                className="inline-flex rounded-full border border-[var(--accent)] bg-[var(--accent)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-white"
              >
                New Chat
              </a>
            )}
          </div>
        </div>
        <div className="flex justify-end items-center gap-2">
          <ThemeToggle />
          <AuthControls clerkEnabled={clerkEnabled} publicSignupEnabled={publicSignupEnabled} />
        </div>
      </div>
    </div>
  );
}

function updateInboxQuery(
  router: ReturnType<typeof useRouter>,
  pathname: string,
  nextQueryInput: string,
  searchParams: ReturnType<typeof useSearchParams>,
) {
  const nextParams = new URLSearchParams(searchParams.toString());
  const nextQuery = nextQueryInput.trim();

  if (nextQuery) {
    nextParams.set("q", nextQuery);
  } else {
    nextParams.delete("q");
  }

  const nextHref = nextParams.toString() ? `${pathname}?${nextParams.toString()}` : pathname;
  startTransition(() => {
    router.replace(nextHref, { scroll: false });
  });
}

import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { PageFrame } from "@/components/page-frame";
import { requireAdminAccess } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { accessInvites, bots, messages, taskRuns, topics, users } from "@/lib/db/schema";
import { env, parseConfiguredEmails } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{
    stage?: string;
    user?: string;
  }>;
}) {
  const params = await searchParams;
  await requireAdminAccess();
  const db = getDb();
  const invites = db
    ? await db
      .select({
        invite: accessInvites,
        acceptedUser: {
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          createdAt: users.createdAt,
        },
      })
      .from(accessInvites)
      .leftJoin(users, eq(accessInvites.acceptedUserId, users.id))
      .orderBy(desc(accessInvites.createdAt))
    : [];
  const knownUsers = db
    ? await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
    : [];
  const acceptedUserIds = invites
    .flatMap((entry) => (entry.invite.acceptedAt && entry.acceptedUser?.id ? [entry.acceptedUser.id] : []));
  const acceptedBots = db && acceptedUserIds.length
    ? await db
      .select({
        id: bots.id,
        userId: bots.userId,
        createdAt: bots.createdAt,
        updatedAt: bots.updatedAt,
      })
      .from(bots)
      .where(inArray(bots.userId, acceptedUserIds))
      .orderBy(desc(bots.createdAt))
    : [];
  const acceptedBotIds = acceptedBots.map((bot) => bot.id);
  const acceptedTopics = db && acceptedBotIds.length
    ? await db
      .select({
        id: topics.id,
        botId: topics.botId,
        createdAt: topics.createdAt,
        updatedAt: topics.updatedAt,
        latestMessageAt: topics.latestMessageAt,
      })
      .from(topics)
      .where(inArray(topics.botId, acceptedBotIds))
      .orderBy(desc(topics.createdAt))
    : [];
  const acceptedTopicIds = acceptedTopics.map((topic) => topic.id);
  const acceptedUserMessages = db && acceptedTopicIds.length
    ? await db
      .select({
        id: messages.id,
        topicId: messages.topicId,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(inArray(messages.topicId, acceptedTopicIds))
      .orderBy(desc(messages.createdAt))
    : [];
  const acceptedTaskRuns = db && acceptedTopicIds.length
    ? await db
      .select({
        id: taskRuns.id,
        topicId: taskRuns.topicId,
        title: taskRuns.title,
        status: taskRuns.status,
        startedAt: taskRuns.startedAt,
        finishedAt: taskRuns.finishedAt,
      })
      .from(taskRuns)
      .where(inArray(taskRuns.topicId, acceptedTopicIds))
      .orderBy(desc(taskRuns.startedAt), desc(taskRuns.finishedAt))
    : [];

  const accepted = invites.filter((entry) => entry.invite.acceptedAt);
  const stale = invites.filter((entry) => isStaleInvite(entry.invite));
  const pending = invites.filter((entry) => isPendingInvite(entry.invite));
  const envAdmins = Array.from(parseConfiguredEmails(env.CREWMATE_ADMIN_EMAILS));
  const dbAdmins = knownUsers.filter((user) => user.role === "admin");
  const activationRows = accepted.map(({ invite, acceptedUser }) => {
    const userId = acceptedUser?.id ?? null;
    const userBots = userId ? acceptedBots.filter((bot) => bot.userId === userId) : [];
    const botIds = userBots.map((bot) => bot.id);
    const userTopics = botIds.length
      ? acceptedTopics.filter((topic) => botIds.includes(topic.botId))
      : [];
    const topicIds = userTopics.map((topic) => topic.id);
    const userMessagesForTopics = topicIds.length
      ? acceptedUserMessages.filter((message) => topicIds.includes(message.topicId))
      : [];
    const firstBotAt = userBots[0]?.createdAt ?? null;
    const firstTopicAt = userTopics[0]?.createdAt ?? null;
    const firstMessageAt = userMessagesForTopics[0]?.createdAt ?? null;
    const lastWorkspaceActivity = [
      invite.lastAuthenticatedAt,
      ...userBots.flatMap((bot) => [bot.updatedAt, bot.createdAt]),
      ...userTopics.flatMap((topic) => [topic.latestMessageAt, topic.updatedAt, topic.createdAt]),
      ...userMessagesForTopics.flatMap((message) => [message.createdAt]),
    ]
      .filter((value): value is Date => Boolean(value))
      .sort((left, right) => right.getTime() - left.getTime())[0] ?? null;

    return {
      invite,
      acceptedUser,
      firstBotAt,
      firstTopicAt,
      firstMessageAt,
      lastWorkspaceActivity,
      botCount: userBots.length,
      topicCount: userTopics.length,
      messageCount: userMessagesForTopics.length,
      stage: getActivationStage({
        firstBotAt,
        firstTopicAt,
        firstMessageAt,
      }),
    };
  });
  const stageCounts = {
    accepted_only: activationRows.filter((row) => row.stage === "accepted_only").length,
    bot_created: activationRows.filter((row) => row.stage === "bot_created").length,
    topic_created: activationRows.filter((row) => row.stage === "topic_created").length,
    first_message: activationRows.filter((row) => row.stage === "first_message").length,
  };
  const dormantAccepted = activationRows.filter((row) => isDormantAcceptedUser(row));
  const selectedStage = normalizeStageFilter(params.stage);
  const filteredActivationRows = activationRows.filter((row) =>
    selectedStage === "all" ? true : row.stage === selectedStage,
  );
  const selectedUserId = params.user ?? filteredActivationRows[0]?.acceptedUser?.id ?? null;
  const selectedUserRow = filteredActivationRows.find((row) => row.acceptedUser?.id === selectedUserId)
    ?? activationRows.find((row) => row.acceptedUser?.id === selectedUserId)
    ?? null;
  const selectedUserBotIds = selectedUserRow?.acceptedUser?.id
    ? acceptedBots
      .filter((bot) => bot.userId === selectedUserRow.acceptedUser?.id)
      .map((bot) => bot.id)
    : [];
  const selectedUserTopicIds = selectedUserBotIds.length
    ? acceptedTopics.filter((topic) => selectedUserBotIds.includes(topic.botId)).map((topic) => topic.id)
    : [];
  const selectedTimeline = selectedUserRow
    ? buildUserTimeline({
      row: selectedUserRow,
      bots: acceptedBots.filter((bot) => selectedUserBotIds.includes(bot.id)),
      topics: acceptedTopics.filter((topic) => selectedUserTopicIds.includes(topic.id)),
      userMessages: acceptedUserMessages.filter((message) => selectedUserTopicIds.includes(message.topicId)),
      taskRuns: acceptedTaskRuns.filter((taskRun) => selectedUserTopicIds.includes(taskRun.topicId)),
    })
    : [];

  return (
    <PageFrame
      eyebrow="Admin / Overview"
      title="Operations Overview"
      description="Use this page for operator-level summaries, invite conversion, and activation health. Use the invite workbench for access changes and follow-up actions."
      actions={
        <Link
          href="/admin/invites"
          className="rounded-full border border-[var(--border)] bg-white/70 px-4 py-2 text-sm font-medium"
        >
          Open Invite Workbench
        </Link>
      }
    >
      <div className="grid gap-4 xl:grid-cols-4">
        <OverviewStat label="Total Invites" value={`${invites.length}`} detail="All database-backed invite records." />
        <OverviewStat label="Pending" value={`${pending.length}`} detail="Invited but not yet accepted." />
        <OverviewStat label="Accepted" value={`${accepted.length}`} detail="Accepted through Clerk and synced locally." />
        <OverviewStat label="Stale" value={`${stale.length}`} detail="Pending for more than 7 days and likely needs follow-up." />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-4">
        <OverviewStat label="Accepted Only" value={`${stageCounts.accepted_only}`} detail="Accepted invite but no bot created yet." />
        <OverviewStat label="Bot Created" value={`${stageCounts.bot_created}`} detail="Created a bot but no topic yet." />
        <OverviewStat label="Topic Created" value={`${stageCounts.topic_created}`} detail="Created a topic but has not sent a first user message." />
        <OverviewStat label="First Message" value={`${stageCounts.first_message}`} detail="Reached the first real interaction milestone." />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-2">Recent Accepted Users</p>
              <p className="text-sm text-muted">The latest users who completed invite acceptance and reached the workspace.</p>
            </div>
            <span className="rounded-full border border-[var(--border)] bg-white/80 px-3 py-1 text-xs font-medium">
              {accepted.length} accepted
            </span>
          </div>
          <div className="space-y-3">
            {accepted.length ? (
              accepted.slice(0, 6).map(({ invite, acceptedUser }) => (
                <article
                  key={invite.id}
                  className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4"
                >
                  <p className="font-medium">{acceptedUser?.name || acceptedUser?.email || invite.email}</p>
                  <p className="mt-1 text-sm text-muted">{acceptedUser?.email || invite.email}</p>
                  <p className="mt-2 text-xs text-muted">Accepted {invite.acceptedAt?.toISOString() || "Unknown time"}</p>
                  {invite.lastAuthenticatedAt ? (
                    <p className="mt-1 text-xs text-muted">Last authenticated {invite.lastAuthenticatedAt.toISOString()}</p>
                  ) : null}
                </article>
              ))
            ) : (
              <EmptyCard text="No accepted invitees yet." />
            )}
          </div>
        </section>

        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-2">Needs Follow-Up</p>
              <p className="text-sm text-muted">Pending invites older than 7 days. These are the first people to check on or re-invite.</p>
            </div>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
              {stale.length} stale
            </span>
          </div>
          <div className="space-y-3">
            {stale.length ? (
              stale.slice(0, 6).map(({ invite }) => (
                <article
                  key={invite.id}
                  className="rounded-[24px] border border-amber-200 bg-amber-50/60 px-5 py-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="font-medium">{invite.email}</p>
                      <p className="mt-1 text-sm text-muted">{invite.note || "No note recorded."}</p>
                      <p className="mt-2 text-xs text-amber-700">
                        Last invite activity {(invite.clerkInvitationUpdatedAt || invite.createdAt).toISOString()}
                      </p>
                    </div>
                    <div className="flex flex-col items-start gap-2 sm:items-end">
                      <Link
                        href={`/admin/invites?status=stale&q=${encodeURIComponent(invite.email)}`}
                        className="rounded-full border border-[var(--border)] bg-white/90 px-3 py-1 text-xs font-medium"
                      >
                        Open In Workbench
                      </Link>
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <EmptyCard text="No stale invites right now." />
            )}
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-2">Activation Funnel</p>
              <p className="text-sm text-muted">Derived from accepted users creating bots, then topics, then sending the first user message. This is a dashboard view, not the place to change access records.</p>
            </div>
            <span className="rounded-full border border-[var(--border)] bg-white/80 px-3 py-1 text-xs font-medium">
              {filteredActivationRows.length} shown / {activationRows.length} accepted users
            </span>
          </div>
          <div className="mb-4 flex flex-wrap gap-2">
            <StageLink stage="all" current={selectedStage} count={activationRows.length} />
            <StageLink stage="accepted_only" current={selectedStage} count={stageCounts.accepted_only} />
            <StageLink stage="bot_created" current={selectedStage} count={stageCounts.bot_created} />
            <StageLink stage="topic_created" current={selectedStage} count={stageCounts.topic_created} />
            <StageLink stage="first_message" current={selectedStage} count={stageCounts.first_message} />
          </div>
          <div className="space-y-3">
            {filteredActivationRows.length ? (
              filteredActivationRows
                .sort((left, right) => {
                  const order = {
                    accepted_only: 0,
                    bot_created: 1,
                    topic_created: 2,
                    first_message: 3,
                  } as const;
                  return order[left.stage] - order[right.stage];
                })
                .slice(0, 8)
                .map((row) => (
                  <article
                    key={row.invite.id}
                    className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{row.acceptedUser?.name || row.acceptedUser?.email || row.invite.email}</p>
                      <FunnelPill stage={row.stage} />
                    </div>
                    <p className="mt-1 text-sm text-muted">{row.acceptedUser?.email || row.invite.email}</p>
                    <p className="mt-2 text-xs text-muted">
                      {row.botCount} bots • {row.topicCount} topics • {row.messageCount} user messages
                    </p>
                    {row.lastWorkspaceActivity ? (
                      <p className="mt-1 text-xs text-muted">
                        Last workspace activity {row.lastWorkspaceActivity.toISOString()}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link
                        href={`/admin?stage=${selectedStage === "all" ? row.stage : selectedStage}&user=${row.acceptedUser?.id ?? ""}`}
                        className="rounded-full border border-[var(--border)] bg-white/90 px-3 py-1 text-xs font-medium"
                      >
                        View Activity
                      </Link>
                      <Link
                        href={`/admin/invites?status=accepted&q=${encodeURIComponent(row.acceptedUser?.email || row.invite.email)}`}
                        className="rounded-full border border-[var(--border)] bg-white/90 px-3 py-1 text-xs font-medium"
                      >
                        Open In Workbench
                      </Link>
                      {row.firstBotAt ? null : (
                        <Link
                          href={`/admin/invites?status=accepted&q=${encodeURIComponent(row.invite.email)}`}
                          className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700"
                        >
                          Follow Up In Workbench
                        </Link>
                      )}
                    </div>
                  </article>
                ))
            ) : (
              <EmptyCard text="No accepted users matched the selected stage." />
            )}
          </div>
        </section>

        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-2">Dormant Accepted Users</p>
              <p className="text-sm text-muted">Accepted users who still have no bot or have gone quiet after acceptance.</p>
            </div>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
              {dormantAccepted.length} dormant
            </span>
          </div>
          <div className="space-y-3">
            {dormantAccepted.length ? (
              dormantAccepted.slice(0, 8).map((row) => (
                <article
                  key={row.invite.id}
                  className="rounded-[24px] border border-amber-200 bg-amber-50/60 px-5 py-4"
                >
                  <p className="font-medium">{row.acceptedUser?.name || row.acceptedUser?.email || row.invite.email}</p>
                  <p className="mt-1 text-sm text-muted">{row.acceptedUser?.email || row.invite.email}</p>
                  <p className="mt-2 text-xs text-amber-700">
                    {row.firstBotAt
                      ? `Inactive since ${row.lastWorkspaceActivity?.toISOString() || row.invite.acceptedAt?.toISOString() || "unknown"}`
                      : `Accepted ${row.invite.acceptedAt?.toISOString() || "unknown time"} but has not created a bot yet.`}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      href={`/admin?user=${row.acceptedUser?.id ?? ""}`}
                      className="rounded-full border border-[var(--border)] bg-white/90 px-3 py-1 text-xs font-medium"
                    >
                      View Activity
                    </Link>
                    <Link
                      href={`/admin/invites?status=accepted&q=${encodeURIComponent(row.acceptedUser?.email || row.invite.email)}`}
                      className="rounded-full border border-[var(--border)] bg-white/90 px-3 py-1 text-xs font-medium"
                    >
                      Open Invite
                    </Link>
                    {!row.firstBotAt ? (
                      <Link
                        href="/bots/new"
                        className="rounded-full border border-[var(--border)] bg-white/90 px-3 py-1 text-xs font-medium"
                      >
                        Share Bot Setup Path
                      </Link>
                    ) : null}
                  </div>
                </article>
              ))
            ) : (
              <EmptyCard text="No dormant accepted users right now." />
            )}
          </div>
        </section>
      </div>

      <div className="mt-4">
        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-2">Accepted User Timeline</p>
              <p className="text-sm text-muted">A derived activity stream for the selected accepted user, using invite acceptance, workspace creation, user prompts, and task starts.</p>
            </div>
            {selectedUserRow?.acceptedUser?.email ? (
              <span className="rounded-full border border-[var(--border)] bg-white/80 px-3 py-1 text-xs font-medium">
                {selectedUserRow.acceptedUser.email}
              </span>
            ) : null}
          </div>
          {selectedUserRow ? (
            <div className="space-y-3">
              {selectedTimeline.length ? (
                selectedTimeline.slice(0, 12).map((item) => (
                  <div
                    key={item.key}
                    className="flex flex-col gap-2 rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div>
                      <p className="font-medium">{item.title}</p>
                      <p className="mt-1 text-sm text-muted">{item.detail}</p>
                    </div>
                    <span className="text-xs text-muted">{item.when.toISOString()}</span>
                  </div>
                ))
              ) : (
                <EmptyCard text="No derived timeline entries for this user yet." />
              )}
            </div>
          ) : (
            <EmptyCard text="Select an accepted user from the funnel or dormant list to inspect their activity timeline." />
          )}
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4">
            <p className="eyebrow mb-2">Operators</p>
            <p className="text-sm text-muted">Real signed-in operators and where admin access currently comes from.</p>
          </div>
          <div className="space-y-3">
            <article className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4">
              <p className="font-medium">Database Admins</p>
              <p className="mt-1 text-sm text-muted">{dbAdmins.length} promoted operators</p>
            </article>
            <article className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4">
              <p className="font-medium">Env Bootstrap Admins</p>
              <p className="mt-1 text-sm text-muted">{envAdmins.length} configured emails</p>
            </article>
            <article className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4">
              <p className="font-medium">Known Users</p>
              <p className="mt-1 text-sm text-muted">{knownUsers.length} users have signed in and been persisted locally.</p>
            </article>
          </div>
        </section>

        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4">
            <p className="eyebrow mb-2">Next Actions</p>
            <p className="text-sm text-muted">The operational checks that matter most for early user testing.</p>
          </div>
          <div className="space-y-3 text-sm text-muted">
            <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4">
              Re-send stale invites from the invite management page.
            </div>
            <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4">
              Promote at least one real signed-in operator to database admin before reducing env bootstrap access.
            </div>
            <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4">
              Watch accepted users who still have empty workspaces and help them create the first bot if needed.
            </div>
          </div>
        </section>
      </div>
    </PageFrame>
  );
}

function OverviewStat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <section className="panel rounded-[28px] px-5 py-5">
      <p className="eyebrow mb-2">{label}</p>
      <p className="text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-2 text-sm text-muted">{detail}</p>
    </section>
  );
}

function EmptyCard({ text }: { text: string }) {
  return (
    <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-6 text-sm text-muted">
      {text}
    </div>
  );
}

function isPendingInvite(invite: {
  acceptedAt: Date | null;
  clerkInvitationStatus: "pending" | "accepted" | "revoked" | "expired" | null;
  clerkInvitationUpdatedAt: Date | null;
  createdAt: Date;
}) {
  return !invite.acceptedAt && !isStaleInvite(invite) && invite.clerkInvitationStatus !== "revoked" && invite.clerkInvitationStatus !== "expired";
}

function isStaleInvite(invite: {
  acceptedAt: Date | null;
  clerkInvitationStatus: "pending" | "accepted" | "revoked" | "expired" | null;
  clerkInvitationUpdatedAt: Date | null;
  createdAt: Date;
}) {
  if (invite.acceptedAt || invite.clerkInvitationStatus === "accepted") {
    return false;
  }

  if (invite.clerkInvitationStatus === "revoked" || invite.clerkInvitationStatus === "expired") {
    return false;
  }

  const referenceDate = invite.clerkInvitationUpdatedAt ?? invite.createdAt;
  return Date.now() - referenceDate.getTime() > 7 * 24 * 60 * 60 * 1000;
}

function getActivationStage(input: {
  firstBotAt: Date | null;
  firstTopicAt: Date | null;
  firstMessageAt: Date | null;
}) {
  if (input.firstMessageAt) {
    return "first_message" as const;
  }

  if (input.firstTopicAt) {
    return "topic_created" as const;
  }

  if (input.firstBotAt) {
    return "bot_created" as const;
  }

  return "accepted_only" as const;
}

function isDormantAcceptedUser(row: {
  invite: {
    acceptedAt: Date | null;
  };
  firstBotAt: Date | null;
  lastWorkspaceActivity: Date | null;
}) {
  if (!row.invite.acceptedAt) {
    return false;
  }

  if (!row.firstBotAt) {
    return true;
  }

  const referenceDate = row.lastWorkspaceActivity ?? row.invite.acceptedAt;
  return Date.now() - referenceDate.getTime() > 7 * 24 * 60 * 60 * 1000;
}

function FunnelPill({
  stage,
}: {
  stage: "accepted_only" | "bot_created" | "topic_created" | "first_message";
}) {
  const copy = {
    accepted_only: "Accepted Only",
    bot_created: "Bot Created",
    topic_created: "Topic Created",
    first_message: "First Message",
  } satisfies Record<typeof stage, string>;
  const tone =
    stage === "first_message"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : stage === "accepted_only"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-[var(--border)] bg-white/80 text-[var(--foreground)]";

  return (
    <span className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${tone}`}>
      {copy[stage]}
    </span>
  );
}

function StageLink({
  stage,
  current,
  count,
}: {
  stage: "all" | "accepted_only" | "bot_created" | "topic_created" | "first_message";
  current: "all" | "accepted_only" | "bot_created" | "topic_created" | "first_message";
  count: number;
}) {
  const label = {
    all: "All",
    accepted_only: "Accepted Only",
    bot_created: "Bot Created",
    topic_created: "Topic Created",
    first_message: "First Message",
  } satisfies Record<typeof stage, string>;

  return (
    <Link
      href={stage === "all" ? "/admin" : `/admin?stage=${stage}`}
      className={
        current === stage
          ? "rounded-full border border-[var(--foreground)] bg-[var(--foreground)] px-3 py-1 text-xs font-medium text-[var(--background-strong)]"
          : "rounded-full border border-[var(--border)] bg-white/80 px-3 py-1 text-xs font-medium"
      }
    >
      {label[stage]} · {count}
    </Link>
  );
}

function normalizeStageFilter(stage?: string) {
  if (
    stage === "accepted_only" ||
    stage === "bot_created" ||
    stage === "topic_created" ||
    stage === "first_message"
  ) {
    return stage;
  }

  return "all" as const;
}

function buildUserTimeline(input: {
  row: {
    invite: {
      id: string;
      email: string;
      acceptedAt: Date | null;
      lastAuthenticatedAt: Date | null;
    };
  };
  bots: Array<{
    id: string;
    createdAt: Date;
    updatedAt: Date;
  }>;
  topics: Array<{
    id: string;
    createdAt: Date;
    updatedAt: Date;
    latestMessageAt: Date | null;
  }>;
  userMessages: Array<{
    id: string;
    topicId: string;
    createdAt: Date;
  }>;
  taskRuns: Array<{
    id: string;
    title: string;
    status: string;
    startedAt: Date | null;
    finishedAt: Date | null;
  }>;
}) {
  const items: Array<{
    key: string;
    title: string;
    detail: string;
    when: Date;
  }> = [];

  if (input.row.invite.acceptedAt) {
    items.push({
      key: `accepted-${input.row.invite.id}`,
      title: "Invite Accepted",
      detail: `${input.row.invite.email} completed invite acceptance.`,
      when: input.row.invite.acceptedAt,
    });
  }

  if (input.row.invite.lastAuthenticatedAt) {
    items.push({
      key: `auth-${input.row.invite.id}`,
      title: "Authenticated",
      detail: "User authenticated with Clerk and re-entered the workspace.",
      when: input.row.invite.lastAuthenticatedAt,
    });
  }

  input.bots.forEach((bot) => {
    items.push({
      key: `bot-${bot.id}`,
      title: "Created Bot",
      detail: "Created a specialist in the workspace.",
      when: bot.createdAt,
    });
  });

  input.topics.forEach((topic) => {
    items.push({
      key: `topic-${topic.id}`,
      title: "Created Topic",
      detail: "Opened a topic under one of their bots.",
      when: topic.createdAt,
    });
  });

  input.userMessages.forEach((message) => {
    items.push({
      key: `message-${message.id}`,
      title: "Sent User Message",
      detail: "Sent a real prompt into a topic.",
      when: message.createdAt,
    });
  });

  input.taskRuns.forEach((taskRun) => {
    if (!taskRun.startedAt) {
      return;
    }

    items.push({
      key: `task-${taskRun.id}`,
      title: "Started Task Run",
      detail: `${taskRun.title} (${taskRun.status})`,
      when: taskRun.startedAt,
    });
  });

  return items.sort((left, right) => right.when.getTime() - left.when.getTime());
}

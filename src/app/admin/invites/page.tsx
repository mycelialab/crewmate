import Link from "next/link";
import { addAccessInviteAction, removeAccessInviteAction, resendAccessInviteAction, setUserRoleAction } from "@/app/actions";
import { desc, eq } from "drizzle-orm";
import { PageFrame } from "@/components/page-frame";
import { requireAdminAccess } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { accessInvites, users } from "@/lib/db/schema";
import { env, hasClerkKeys, isPublicSignupEnabled, parseConfiguredEmails } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function AdminInvitesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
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
  const envInviteEmails = Array.from(parseConfiguredEmails(env.CREWMATE_INVITED_EMAILS));
  const adminEmails = Array.from(parseConfiguredEmails(env.CREWMATE_ADMIN_EMAILS));
  const acceptedCount = invites.filter((entry) => entry.invite.acceptedAt).length;
  const pendingCount = invites.filter(
    (entry) => !entry.invite.acceptedAt && entry.invite.clerkInvitationStatus !== "expired" && entry.invite.clerkInvitationStatus !== "revoked",
  ).length;
  const dbAdminCount = knownUsers.filter((user) => user.role === "admin").length;
  const staleCount = invites.filter((entry) => isStaleInvite(entry.invite)).length;
  const filteredInvites = invites.filter((entry) => matchesInviteFilters(entry, params));

  return (
    <PageFrame
      eyebrow="Admin / Invites"
      title="Invite Workbench"
      description="Use this page for access changes, invite sends, re-sends, removals, and admin-role operations. Use the overview page for funnel and health summaries."
      actions={
        <Link
          href="/admin"
          className="rounded-full border border-[var(--border)] bg-white/70 px-4 py-2 text-sm font-medium"
        >
          Back To Overview
        </Link>
      }
    >
      <div className="mb-4 grid gap-4 xl:grid-cols-4">
        <AccessStat
          label="Access Mode"
          value={isPublicSignupEnabled ? "Public sign-up" : "Invite only"}
          detail={isPublicSignupEnabled ? "Anyone with a Clerk account can enter." : "Users need both app access and Clerk sign-in."}
        />
        <AccessStat
          label="Clerk"
          value={hasClerkKeys ? "Connected" : "Disabled"}
          detail={hasClerkKeys ? "Admin invites send Clerk invitations automatically." : "Invite records only update the app allowlist."}
        />
        <AccessStat
          label="DB Allowlist"
          value={`${invites.length}`}
          detail="Persistent invite records stored in Crewmate."
        />
        <AccessStat
          label="Invite Lifecycle"
          value={`${acceptedCount} accepted / ${pendingCount} pending`}
          detail="Accepted users are tracked locally from Clerk webhooks."
        />
      </div>

      <div className="mb-4 grid gap-4 xl:grid-cols-2">
        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-2">Database Admins</p>
              <p className="text-sm text-muted">This is an operator control surface. Promote or demote admins here instead of relying on overview pages.</p>
            </div>
            <span className="rounded-full border border-[var(--border)] bg-white/80 px-3 py-1 text-xs font-medium">
              {dbAdminCount} admins
            </span>
          </div>
          {knownUsers.length ? (
            <div className="space-y-3">
              {knownUsers.map((user) => (
                <article
                  key={user.id}
                  className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{user.name || user.email}</p>
                        <StatusPill label={`DB ${user.role}`} tone={user.role === "admin" ? "success" : "neutral"} />
                        {adminEmails.includes(user.email.toLowerCase()) ? (
                          <StatusPill label="Env admin" tone="neutral" />
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm text-muted">{user.email}</p>
                      <p className="mt-2 text-xs text-muted">Known since {user.createdAt.toISOString()}</p>
                    </div>
                    <form action={setUserRoleAction} className="flex items-center gap-2">
                      <input type="hidden" name="userId" value={user.id} />
                      <input
                        type="hidden"
                        name="role"
                        value={user.role === "admin" ? "member" : "admin"}
                      />
                      <button className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1 text-xs font-medium">
                        {user.role === "admin" ? "Make Member" : "Make Admin"}
                      </button>
                    </form>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-6 text-sm text-muted">
              No known signed-in users yet.
            </div>
          )}
        </section>

        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4">
            <p className="eyebrow mb-2">Admin Sources</p>
            <p className="text-sm text-muted">Keep env admins only for bootstrap. Once a user has signed in, promote them to a database admin here.</p>
          </div>
          <EmailList values={adminEmails} emptyLabel="No env-configured admins yet." />
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <section className="panel rounded-[28px] px-6 py-6">
          <p className="eyebrow mb-3">Add Invite</p>
          <p className="mb-4 text-sm text-muted">
            This workbench is the source of truth for invite operations. Saving an invite always updates Crewmate&apos;s allowlist. When Clerk is configured, it also sends or reuses a pending Clerk invitation for the same email.
          </p>
          <form action={addAccessInviteAction} className="space-y-3">
            <input
              name="email"
              placeholder="tester@example.com"
              className="w-full rounded-2xl border border-[var(--border)] bg-white/80 px-4 py-3 text-sm outline-none"
            />
            <textarea
              name="note"
              rows={3}
              placeholder="Optional note"
              className="w-full rounded-[24px] border border-[var(--border)] bg-white/80 px-4 py-3 text-sm outline-none"
            />
            <div className="flex justify-end">
              <button className="rounded-full bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background-strong)]">
                Save And Invite
              </button>
            </div>
          </form>

          <div className="mt-5 rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4">
            <p className="eyebrow mb-2">Configuration Notes</p>
            <div className="space-y-2 text-sm text-muted">
              <p>Admins come from <code>CREWMATE_ADMIN_EMAILS</code>.</p>
              <p>Env fallback invites come from <code>CREWMATE_INVITED_EMAILS</code>.</p>
              <p>Optional Clerk invite redirect comes from <code>CREWMATE_INVITE_REDIRECT_URL</code>.</p>
              <p>Webhook verification uses <code>CLERK_WEBHOOK_SIGNING_SECRET</code>.</p>
            </div>
          </div>
        </section>

        <section className="panel rounded-[28px] px-6 py-6">
          <form className="mb-5 grid gap-3 md:grid-cols-[minmax(0,2fr)_180px_auto]">
            <input
              type="text"
              name="q"
              defaultValue={params.q ?? ""}
              placeholder="Search email, note, accepted user, or status"
              className="rounded-2xl border border-[var(--border)] bg-[var(--background-strong)] px-4 py-3 text-sm outline-none"
            />
            <select
              name="status"
              defaultValue={params.status ?? "all"}
              className="rounded-2xl border border-[var(--border)] bg-[var(--background-strong)] px-4 py-3 text-sm outline-none"
            >
              <option value="all">All invite states</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="stale">Stale follow-up</option>
              <option value="revoked">Revoked</option>
              <option value="expired">Expired</option>
            </select>
            <button className="rounded-full bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background-strong)]">
              Filter
            </button>
          </form>

          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-2">Allowlisted Emails</p>
              <p className="text-sm text-muted">These emails can enter the Crewmate workspace when invite-only mode is active. This is the page for direct invite-state actions.</p>
            </div>
            <span className="rounded-full border border-[var(--border)] bg-white/80 px-3 py-1 text-xs font-medium">
              {filteredInvites.length} shown / {invites.length} total
            </span>
          </div>

          <div className="mb-4 flex flex-wrap gap-2 text-xs font-medium text-muted">
            <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
              {pendingCount} pending
            </span>
            <span className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1">
              {acceptedCount} accepted
            </span>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-700">
              {staleCount} stale
            </span>
          </div>

          <div className="space-y-3">
            {filteredInvites.length ? (
              filteredInvites.map(({ invite, acceptedUser }) => {
                const statusLabel = invite.clerkInvitationStatus
                  ? `Clerk ${invite.clerkInvitationStatus}`
                  : hasClerkKeys
                    ? "Clerk status unknown"
                    : "Clerk disabled";

                return (
                  <article
                    key={invite.id}
                    className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{invite.email}</p>
                          <StatusPill label="Crewmate allowlisted" tone="neutral" />
                          <StatusPill
                            label={statusLabel}
                            tone={toneForInvitationStatus(invite.clerkInvitationStatus)}
                          />
                          {invite.acceptedAt ? (
                            <StatusPill label="Accepted" tone="success" />
                          ) : null}
                          {isStaleInvite(invite) ? (
                            <StatusPill label="Needs follow-up" tone="warn" />
                          ) : null}
                        </div>
                        <p className="mt-1 text-sm text-muted">{invite.note || "No note recorded."}</p>
                        <p className="mt-2 text-xs text-muted">Allowlisted {invite.createdAt.toISOString()}</p>
                        {invite.clerkInvitationUpdatedAt ? (
                          <p className="mt-1 text-xs text-muted">
                            Clerk updated {invite.clerkInvitationUpdatedAt.toISOString()}
                          </p>
                        ) : null}
                        {invite.acceptedAt ? (
                          <p className="mt-1 text-xs text-muted">
                            Accepted {invite.acceptedAt.toISOString()}
                            {acceptedUser?.email ? ` by ${acceptedUser.name || acceptedUser.email}` : ""}
                          </p>
                        ) : null}
                        {invite.lastAuthenticatedAt ? (
                          <p className="mt-1 text-xs text-muted">
                            Last authenticated {invite.lastAuthenticatedAt.toISOString()}
                          </p>
                        ) : null}
                        {isStaleInvite(invite) ? (
                          <p className="mt-1 text-xs text-amber-700">
                            Pending for more than 7 days without acceptance. Consider following up or re-sending the invite.
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-col items-start gap-2 sm:items-end">
                        {!invite.acceptedAt ? (
                          <form action={resendAccessInviteAction}>
                            <input type="hidden" name="inviteId" value={invite.id} />
                            <button className="rounded-full border border-[var(--border)] bg-white/90 px-3 py-1 text-xs font-medium">
                              Re-send
                            </button>
                          </form>
                        ) : null}
                        <form action={removeAccessInviteAction}>
                          <input type="hidden" name="inviteId" value={invite.id} />
                          <button className="rounded-full border border-[var(--border)] bg-[var(--background-strong)] px-3 py-1 text-xs font-medium">
                            Remove
                          </button>
                        </form>
                      </div>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-6 text-sm text-muted">
                No invite entries matched the current filters.
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4">
            <p className="eyebrow mb-2">Env Fallback Invites</p>
            <p className="text-sm text-muted">These addresses still work even if the database allowlist is empty.</p>
          </div>
          <EmailList values={envInviteEmails} emptyLabel="No env fallback invites configured." />
        </section>

        <section className="panel rounded-[28px] px-6 py-6">
          <div className="mb-4">
            <p className="eyebrow mb-2">Role Guidance</p>
            <p className="text-sm text-muted">Promote at least one real signed-in operator to database admin before removing env-based bootstrap access.</p>
          </div>
          <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-6 text-sm text-muted">
            Database admins are checked during request-time auth, so they can manage invites even if deployment env vars are later reduced.
          </div>
        </section>
      </div>
    </PageFrame>
  );
}

function AccessStat({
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

function EmailList({
  values,
  emptyLabel,
}: {
  values: string[];
  emptyLabel: string;
}) {
  if (!values.length) {
    return (
      <div className="rounded-[24px] border border-[var(--border)] bg-white/75 px-5 py-6 text-sm text-muted">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {values.map((value) => (
        <span
          key={value}
          className="rounded-full border border-[var(--border)] bg-white/80 px-3 py-1 text-sm"
        >
          {value}
        </span>
      ))}
    </div>
  );
}

function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: "neutral" | "success" | "warn";
}) {
  const toneClass =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : tone === "warn"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-[var(--border)] bg-white/80 text-[var(--foreground)]";

  return (
    <span className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${toneClass}`}>
      {label}
    </span>
  );
}

function toneForInvitationStatus(status: "pending" | "accepted" | "revoked" | "expired" | null) {
  if (!status) {
    return "warn" as const;
  }

  if (status === "pending" || status === "accepted") {
    return "success" as const;
  }

  return "warn" as const;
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

function matchesInviteFilters(
  entry: {
    invite: {
      email: string;
      note: string | null;
      acceptedAt: Date | null;
      clerkInvitationStatus: "pending" | "accepted" | "revoked" | "expired" | null;
      lastAuthenticatedAt: Date | null;
      clerkInvitationUpdatedAt: Date | null;
      createdAt: Date;
    };
    acceptedUser: {
      email: string | null;
      name: string | null;
    } | null;
  },
  filters: {
    q?: string;
    status?: string;
  },
) {
  const status = filters.status ?? "all";
  const invite = entry.invite;

  if (status === "pending" && (invite.acceptedAt || isStaleInvite(invite) || invite.clerkInvitationStatus === "revoked" || invite.clerkInvitationStatus === "expired")) {
    return false;
  }

  if (status === "accepted" && !invite.acceptedAt) {
    return false;
  }

  if (status === "stale" && !isStaleInvite(invite)) {
    return false;
  }

  if (status === "revoked" && invite.clerkInvitationStatus !== "revoked") {
    return false;
  }

  if (status === "expired" && invite.clerkInvitationStatus !== "expired") {
    return false;
  }

  if (filters.q?.trim()) {
    const needle = filters.q.toLowerCase();
    const haystack = [
      invite.email,
      invite.note ?? "",
      invite.clerkInvitationStatus ?? "",
      entry.acceptedUser?.email ?? "",
      entry.acceptedUser?.name ?? "",
      invite.acceptedAt ? "accepted" : "pending",
      isStaleInvite(invite) ? "stale" : "",
    ]
      .join("\n")
      .toLowerCase();

    if (!haystack.includes(needle)) {
      return false;
    }
  }

  return true;
}

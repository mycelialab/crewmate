import type { UserJSON } from "@clerk/backend";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { accessInvites, users } from "@/lib/db/schema";
import type { ClerkInvitationSummary } from "@/lib/auth/clerk-invitations";

export async function syncInviteFromClerkInvitation(input: {
  email: string;
  invitation: ClerkInvitationSummary | null;
}) {
  const db = getDb();

  if (!db || !input.invitation) {
    return null;
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const [updated] = await db
    .update(accessInvites)
    .set({
      clerkInvitationId: input.invitation.id,
      clerkInvitationStatus: input.invitation.status,
      clerkInvitationCreatedAt: new Date(input.invitation.createdAt),
      clerkInvitationUpdatedAt: new Date(input.invitation.updatedAt),
      acceptedAt:
        input.invitation.status === "accepted" ? new Date(input.invitation.updatedAt) : null,
    })
    .where(eq(accessInvites.email, normalizedEmail))
    .returning();

  return updated ?? null;
}

export async function upsertUserFromClerk(input: {
  externalAuthId: string;
  email: string;
  name?: string | null;
}) {
  const db = getDb();

  if (!db) {
    return null;
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const [user] = await db
    .insert(users)
    .values({
      externalAuthId: input.externalAuthId,
      email: normalizedEmail,
      name: input.name?.trim() || null,
    })
    .onConflictDoUpdate({
      target: users.externalAuthId,
      set: {
        email: normalizedEmail,
        name: input.name?.trim() || null,
      },
    })
    .returning();

  return user;
}

export async function markInviteAcceptedFromUser(input: {
  email: string;
  userId: string;
  acceptedAt?: Date | null;
  lastAuthenticatedAt?: Date | null;
}) {
  const db = getDb();

  if (!db) {
    return null;
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await db.query.accessInvites.findFirst({
    where: eq(accessInvites.email, normalizedEmail),
  });

  if (!existing) {
    return null;
  }

  const [updated] = await db
    .update(accessInvites)
    .set({
      acceptedUserId: input.userId,
      clerkInvitationStatus: "accepted",
      acceptedAt: existing.acceptedAt ?? input.acceptedAt ?? new Date(),
      lastAuthenticatedAt: input.lastAuthenticatedAt ?? existing.lastAuthenticatedAt,
      clerkInvitationUpdatedAt: input.lastAuthenticatedAt ?? input.acceptedAt ?? new Date(),
    })
    .where(eq(accessInvites.id, existing.id))
    .returning();

  return updated ?? null;
}

export async function syncInviteFromClerkUser(user: UserJSON) {
  const email = resolvePrimaryClerkEmail(user);

  if (!email) {
    return null;
  }

  const persistedUser = await upsertUserFromClerk({
    externalAuthId: user.id,
    email,
    name: [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username || null,
  });

  if (!persistedUser) {
    return null;
  }

  return markInviteAcceptedFromUser({
    email,
    userId: persistedUser.id,
    acceptedAt: fromEpoch(user.created_at),
    lastAuthenticatedAt: fromEpoch(user.last_sign_in_at ?? user.last_active_at),
  });
}

export function resolvePrimaryClerkEmail(user: Pick<UserJSON, "primary_email_address_id" | "email_addresses">) {
  const primary = user.email_addresses.find((entry) => entry.id === user.primary_email_address_id);
  return (primary ?? user.email_addresses[0])?.email_address?.toLowerCase() ?? null;
}

function fromEpoch(value?: number | null) {
  if (!value) {
    return null;
  }

  return new Date(value);
}

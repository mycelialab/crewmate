import { clerkClient } from "@clerk/nextjs/server";
import { env, hasClerkKeys } from "@/lib/env";

export type ClerkInvitationSummary = {
  id: string;
  emailAddress: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  createdAt: number;
  updatedAt: number;
  url?: string;
  revoked?: boolean;
};

export async function listClerkInvitations(options?: {
  query?: string;
  limit?: number;
}) {
  if (!hasClerkKeys) {
    return [] satisfies ClerkInvitationSummary[];
  }

  const client = await clerkClient();
  const response = await client.invitations.getInvitationList({
    query: options?.query,
    limit: options?.limit ?? 100,
  });

  return response.data.map(toSummary);
}

export async function ensureClerkInvitation(emailAddress: string) {
  if (!hasClerkKeys) {
    return null;
  }

  const normalizedEmail = emailAddress.trim().toLowerCase();
  const existing = await listClerkInvitations({
    query: normalizedEmail,
    limit: 20,
  });
  const current = existing
    .filter((entry) => entry.emailAddress.toLowerCase() === normalizedEmail)
    .sort((left, right) => right.updatedAt - left.updatedAt)[0];

  if (current && current.status === "pending") {
    return current;
  }

  if (current && current.status === "accepted") {
    return current;
  }

  return createClerkInvitation(normalizedEmail);
}

export async function reissueClerkInvitation(emailAddress: string) {
  if (!hasClerkKeys) {
    return null;
  }

  const normalizedEmail = emailAddress.trim().toLowerCase();
  await revokePendingClerkInvitations(normalizedEmail);
  return createClerkInvitation(normalizedEmail);
}

async function createClerkInvitation(emailAddress: string) {
  const client = await clerkClient();
  const invitation = await client.invitations.createInvitation({
    emailAddress,
    ignoreExisting: true,
    notify: true,
    redirectUrl: env.CREWMATE_INVITE_REDIRECT_URL || undefined,
    templateSlug: "invitation",
    publicMetadata: {
      crewmateAccess: true,
    },
  });

  return toSummary(invitation);
}

export async function revokePendingClerkInvitations(emailAddress: string) {
  if (!hasClerkKeys) {
    return [];
  }

  const client = await clerkClient();
  const invitations = await listClerkInvitations({
    query: emailAddress,
    limit: 20,
  });
  const pending = invitations.filter((entry) => entry.emailAddress.toLowerCase() === emailAddress && entry.status === "pending");

  if (!pending.length) {
    return [];
  }

  const revoked = await Promise.all(
    pending.map((entry) => client.invitations.revokeInvitation(entry.id)),
  );

  return revoked.map(toSummary);
}

function toSummary(invitation: {
  id: string;
  emailAddress: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  createdAt: number;
  updatedAt: number;
  url?: string;
  revoked?: boolean;
}) {
  return {
    id: invitation.id,
    emailAddress: invitation.emailAddress,
    status: invitation.status,
    createdAt: invitation.createdAt,
    updatedAt: invitation.updatedAt,
    url: invitation.url,
    revoked: invitation.revoked,
  } satisfies ClerkInvitationSummary;
}

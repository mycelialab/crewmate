import { auth, currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { env, isClerkActive, isPublicSignupEnabled, parseConfiguredEmails } from "@/lib/env";

export type ViewerActor = {
  externalAuthId: string;
  email: string;
  name: string;
};

const localDevActor: ViewerActor = {
  externalAuthId: "local-dev-user",
  email: "local-dev-user@crewmate.local",
  name: "Local Dev User",
};

export type ViewerAccessState =
  | {
      hasAccess: true;
      isSignedIn: true;
      isAdmin: boolean;
      actor: ViewerActor;
      reason: "local_mode" | "public_signup" | "admin" | "invited";
      invite: {
        acceptedAt: Date | null;
        lastAuthenticatedAt: Date | null;
        clerkInvitationStatus: "pending" | "accepted" | "revoked" | "expired" | null;
      } | null;
    }
  | {
      hasAccess: false;
      isSignedIn: true;
      isAdmin: boolean;
      actor: ViewerActor;
      reason: "not_invited";
      invite: null;
    }
  | {
      hasAccess: false;
      isSignedIn: false;
      isAdmin: false;
      actor: null;
      reason: "not_signed_in";
      invite: null;
    };

export async function requireSessionIfConfigured() {
  if (!isClerkActive) {
    return null;
  }

  const session = await auth();

  if (!session.userId) {
    redirect("/");
  }

  return session;
}

export async function getSessionIfConfigured() {
  if (!isClerkActive) {
    return null;
  }

  return auth();
}

export async function getViewerActor() {
  const access = await getViewerAccessState();
  return access.hasAccess ? access.actor : null;
}

export async function getViewerAccessState(): Promise<ViewerAccessState> {
  if (!isClerkActive) {
    return {
      hasAccess: true,
      isSignedIn: true,
      isAdmin: true,
      actor: localDevActor,
      reason: "local_mode",
      invite: null,
    };
  }

  const session = await auth();

  if (!session.userId) {
    return {
      hasAccess: false,
      isSignedIn: false,
      isAdmin: false,
      actor: null,
      reason: "not_signed_in",
      invite: null,
    };
  }

  const user = await currentUser();
  const email = user?.primaryEmailAddress?.emailAddress || `${session.userId}@crewmate.local`;
  const actor = {
    externalAuthId: session.userId,
    email,
    name: user?.fullName || user?.firstName || "Crewmate User",
  } satisfies ViewerActor;
  const envAdmin = parseConfiguredEmails(env.CREWMATE_ADMIN_EMAILS).has(actor.email.toLowerCase());
  const db = getDb();
  const persistedUser = db ? await getPersistedViewerUser(actor.externalAuthId) : null;
  const isAdmin = envAdmin || persistedUser?.role === "admin";

  if (isPublicSignupEnabled) {
    return {
      hasAccess: true,
      isSignedIn: true,
      isAdmin,
      actor,
      reason: "public_signup",
      invite: null,
    };
  }

  if (isAdmin) {
    return {
      hasAccess: true,
      isSignedIn: true,
      isAdmin: true,
      actor,
      reason: "admin",
      invite: null,
    };
  }

  const invitedEmails = parseConfiguredEmails(env.CREWMATE_INVITED_EMAILS);

  if (db) {
    const invite = await db.query.accessInvites.findFirst({
      where: (table, { eq }) => eq(table.email, actor.email.toLowerCase()),
    });

    if (invite) {
      return {
        hasAccess: true,
        isSignedIn: true,
        isAdmin: false,
        actor,
        reason: "invited",
        invite: {
          acceptedAt: invite.acceptedAt,
          lastAuthenticatedAt: invite.lastAuthenticatedAt,
          clerkInvitationStatus: invite.clerkInvitationStatus,
        },
      };
    }
  }

  if (invitedEmails.has(actor.email.toLowerCase())) {
    return {
      hasAccess: true,
      isSignedIn: true,
      isAdmin: false,
      actor,
      reason: "invited",
      invite: null,
    };
  }

  return {
    hasAccess: false,
    isSignedIn: true,
    isAdmin: false,
    actor,
    reason: "not_invited",
    invite: null,
  };
}

export async function requireWorkspaceAccess() {
  const access = await getViewerAccessState();

  if (access.hasAccess) {
    return access.actor;
  }

  if (!access.isSignedIn) {
    redirect("/");
  }

  redirect("/access");
}

export async function requireAdminAccess() {
  const access = await getViewerAccessState();

  if (access.hasAccess && access.isAdmin) {
    return access.actor;
  }

  if (!access.isSignedIn) {
    redirect("/");
  }

  redirect("/access");
}

async function getPersistedViewerUser(externalAuthId: string) {
  const db = getDb();

  if (!db) {
    return null;
  }

  try {
    return await db.query.users.findFirst({
      where: eq(users.externalAuthId, externalAuthId),
    });
  } catch (error) {
    if (isMissingRoleColumnError(error)) {
      return null;
    }

    throw error;
  }
}

function isMissingRoleColumnError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const cause =
    "cause" in error && error.cause && typeof error.cause === "object"
      ? error.cause
      : error;

  return "code" in cause && cause.code === "42703";
}

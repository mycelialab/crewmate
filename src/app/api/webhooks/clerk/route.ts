import { verifyWebhook } from "@clerk/backend/webhooks";
import type { UserJSON } from "@clerk/backend";
import { NextResponse } from "next/server";
import { syncInviteFromClerkUser } from "@/lib/auth/access-invite-sync";
import { env, hasDatabaseUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!hasDatabaseUrl || !env.CLERK_WEBHOOK_SIGNING_SECRET) {
    return NextResponse.json(
      { error: "Webhook handling is not configured." },
      { status: 503 },
    );
  }

  try {
    const event = await verifyWebhook(request, {
      signingSecret: env.CLERK_WEBHOOK_SIGNING_SECRET,
    });

    switch (event.type) {
      case "user.created":
      case "user.updated":
        await syncInviteFromClerkUser(event.data as UserJSON);
        break;
      case "session.created":
        if (event.data.user) {
          await syncInviteFromClerkUser(event.data.user);
        }
        break;
      default:
        break;
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error("Failed to process Clerk webhook", error);
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }
}

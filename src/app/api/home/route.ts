import { NextResponse } from "next/server";
import { getViewerAccessState, getViewerActor } from "@/lib/auth/guards";
import { getTopicInboxShellReadModel } from "@/lib/data/read-models";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await getViewerAccessState();
  if (access.isSignedIn && !access.hasAccess) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const actor = await getViewerActor();
  return NextResponse.json(await getTopicInboxShellReadModel(actor));
}

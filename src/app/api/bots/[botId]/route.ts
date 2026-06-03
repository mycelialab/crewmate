import { NextResponse } from "next/server";
import { getViewerAccessState, getViewerActor } from "@/lib/auth/guards";
import { getBotDetailReadModel } from "@/lib/data/read-models";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ botId: string }> },
) {
  const access = await getViewerAccessState();
  if (!access.hasAccess) {
    return NextResponse.json({ error: access.isSignedIn ? "Forbidden" : "Unauthorized" }, { status: access.isSignedIn ? 403 : 401 });
  }
  const { botId } = await params;
  const actor = await getViewerActor();
  const botDetail = await getBotDetailReadModel(botId, actor);

  if (!botDetail) {
    return NextResponse.json({ error: "Bot not found" }, { status: 404 });
  }

  return NextResponse.json(botDetail);
}

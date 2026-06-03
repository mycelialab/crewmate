import { NextResponse } from "next/server";
import { getViewerAccessState, getViewerActor } from "@/lib/auth/guards";
import { getTopicDetailReadModel } from "@/lib/data/read-models";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ topicId: string }> },
) {
  const access = await getViewerAccessState();
  if (!access.hasAccess) {
    return NextResponse.json({ error: access.isSignedIn ? "Forbidden" : "Unauthorized" }, { status: access.isSignedIn ? 403 : 401 });
  }
  const { topicId } = await params;
  const actor = await getViewerActor();
  const topicDetail = await getTopicDetailReadModel(topicId, actor);

  if (!topicDetail) {
    return NextResponse.json({ error: "Topic not found" }, { status: 404 });
  }

  return NextResponse.json(topicDetail);
}

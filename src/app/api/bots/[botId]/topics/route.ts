import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getViewerAccessState } from "@/lib/auth/guards";
import { hasClerkKeys } from "@/lib/env";
import { createTopicRecord } from "@/lib/data/write-models";
import {
  botIdParamSchema,
  createTopicApiBodySchema,
  parseJsonBody,
} from "@/lib/input-validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ botId: string }> },
) {
  const access = await getViewerAccessState();
  if (!access.hasAccess) {
    return NextResponse.json({ error: access.isSignedIn ? "Forbidden" : "Unauthorized" }, { status: access.isSignedIn ? 403 : 401 });
  }
  if (hasClerkKeys) {
    const session = await auth();
    if (!session.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const parsedParams = botIdParamSchema.safeParse(await params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: parsedParams.error.issues[0]?.message || "Invalid bot id." }, { status: 400 });
  }

  const parsedBody = await parseJsonBody(request, createTopicApiBodySchema);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  }

  const topic = await createTopicRecord({
    botId: parsedParams.data.botId,
    title: parsedBody.data.title,
    goal: parsedBody.data.goal,
    constraints: parsedBody.data.constraints,
  });

  return NextResponse.json({ topic }, { status: 201 });
}

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getViewerAccessState } from "@/lib/auth/guards";
import { hasClerkKeys } from "@/lib/env";
import { createTopicMessageRecord } from "@/lib/data/write-models";
import {
  parseJsonBody,
  postTopicMessageApiBodySchema,
  topicIdParamSchema,
} from "@/lib/input-validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ topicId: string }> },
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

  const parsedParams = topicIdParamSchema.safeParse(await params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: parsedParams.error.issues[0]?.message || "Invalid topic id." }, { status: 400 });
  }

  const parsedBody = await parseJsonBody(request, postTopicMessageApiBodySchema);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  }

  const result = await createTopicMessageRecord({
    topicId: parsedParams.data.topicId,
    text: parsedBody.data.text,
    replyToMessageId: parsedBody.data.replyToMessageId,
    quoteMessageId: parsedBody.data.quoteMessageId,
  });

  return NextResponse.json(result, { status: 201 });
}

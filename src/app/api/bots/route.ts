import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getViewerAccessState, getViewerActor } from "@/lib/auth/guards";
import { hasClerkKeys } from "@/lib/env";
import { listBotsReadModel } from "@/lib/data/read-models";
import { createBotRecord } from "@/lib/data/write-models";
import { createBotApiBodySchema, parseJsonBody } from "@/lib/input-validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await getViewerAccessState();
  if (!access.hasAccess) {
    return NextResponse.json({ error: access.isSignedIn ? "Forbidden" : "Unauthorized" }, { status: access.isSignedIn ? 403 : 401 });
  }
  const actor = await getViewerActor();
  return NextResponse.json(await listBotsReadModel(actor));
}

export async function POST(request: Request) {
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

  const parsedBody = await parseJsonBody(request, createBotApiBodySchema);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  }

  const actor = await getViewerActor();
  const bot = await createBotRecord({
    name: parsedBody.data.name,
    roleSummary: parsedBody.data.roleSummary,
    description: parsedBody.data.description,
  }, actor ?? undefined);

  return NextResponse.json({ bot }, { status: 201 });
}

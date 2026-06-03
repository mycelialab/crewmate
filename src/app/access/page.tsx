import Link from "next/link";
import { getViewerAccessState } from "@/lib/auth/guards";
import { isPublicSignupEnabled } from "@/lib/env";

export default async function AccessPage() {
  const access = await getViewerAccessState();

  return (
    <div className="mx-auto max-w-2xl space-y-6 rounded-[24px] border border-white/10 bg-white/5 p-6">
      <div>
        <p className="eyebrow text-[11px] uppercase tracking-[0.3em] text-white/50">Access</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">You need an invitation to enter the topic inbox.</h1>
        <p className="mt-2 text-sm text-white/65">
          {isPublicSignupEnabled
            ? "Public sign-up is enabled but the workspace is still gated."
            : "This deployment requires invite-only access so each topic stays controlled."}
        </p>
      </div>

      <div className="space-y-4 rounded-[20px] border border-white/10 bg-white/5 p-4 text-sm text-white/70">
        <div>
          <p className="font-semibold text-white">Current mode</p>
          <p>{isPublicSignupEnabled ? "Public sign-up open." : "Invite-only mode."}</p>
        </div>
        <div>
          <p className="font-semibold text-white">Your status</p>
          <p>{access.actor?.email ?? "Not signed in"}</p>
        </div>
        <div>
          <p className="font-semibold text-white">Next step</p>
          <p>Ask the workspace owner to send you a Clerk invite so you can open topics.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/"
          className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[var(--foreground)]"
        >
          Back to Topics
        </Link>
        <Link
          href="/admin/invites"
          className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white"
        >
          Invite Workbench
        </Link>
      </div>
    </div>
  );
}

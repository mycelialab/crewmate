"use client";

import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";

type AuthControlsProps = {
  clerkEnabled: boolean;
  publicSignupEnabled: boolean;
};

export function AuthControls({ clerkEnabled, publicSignupEnabled }: AuthControlsProps) {
  if (!clerkEnabled) {
    return (
      <div className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-4 py-2 text-sm text-[var(--muted)]">
        Local mode
      </div>
    );
  }

  return (
    <>
      <Show when="signed-in" fallback={<SignedOutControl publicSignupEnabled={publicSignupEnabled} />}>
        <div className="rounded-full bg-[var(--foreground)] px-2 py-1 text-[var(--background-strong)]">
          <UserButton />
        </div>
      </Show>
    </>
  );
}

function SignedOutControl({ publicSignupEnabled }: Pick<AuthControlsProps, "publicSignupEnabled">) {
  return (
    <div className="flex items-center gap-2">
      <SignInButton mode="modal">
        <button className="rounded-full bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background-strong)]">
          Sign In
        </button>
      </SignInButton>
      {publicSignupEnabled ? (
        <SignUpButton mode="modal">
          <button className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-4 py-2 text-sm font-medium text-[var(--foreground)]">
            Sign Up
          </button>
        </SignUpButton>
      ) : (
        <div className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-4 py-2 text-sm text-[var(--muted)]">
          Invite only
        </div>
      )}
    </div>
  );
}

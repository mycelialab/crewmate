export async function CrewmateShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="crewmate-shell min-h-screen text-[var(--foreground)]">
      <div className="mx-auto flex min-h-screen max-w-[1480px] flex-col px-2.5 py-2.5 sm:px-3 sm:py-3 lg:px-4 lg:py-4">
        <main className="min-h-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

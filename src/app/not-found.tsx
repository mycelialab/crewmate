import Link from "next/link";

export default function NotFound() {
  return (
    <div className="panel rounded-[28px] px-6 py-10 text-center">
      <p className="eyebrow mb-3">Not Found</p>
      <h1 className="text-3xl font-semibold tracking-tight">This bot or topic does not exist.</h1>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-muted">
        The current build uses seeded MVP data. Once real APIs are wired in, this route will resolve against persistent records.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex rounded-full bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background-strong)]"
      >
        Go Home
      </Link>
    </div>
  );
}

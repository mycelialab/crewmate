import Link from "next/link";

export function ActionButton({
  href,
  label,
  secondary = false,
}: {
  href: string;
  label: string;
  secondary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={
        secondary
          ? "rounded-full border border-[var(--border)] bg-white/70 px-4 py-2 text-sm font-medium"
          : "rounded-full bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background-strong)]"
      }
    >
      {label}
    </Link>
  );
}

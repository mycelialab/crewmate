export function PageFrame({
  title,
  eyebrow,
  description,
  actions,
  children,
}: {
  title: string;
  eyebrow: string;
  description: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="panel rounded-[28px] px-6 py-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="eyebrow mb-2">{eyebrow}</p>
            <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">{description}</p>
          </div>
          {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
        </div>
      </div>

      {children}
    </section>
  );
}

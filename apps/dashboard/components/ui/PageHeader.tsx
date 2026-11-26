import type { ReactNode } from "react";

export default function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-2">
      <div className="min-w-0 space-y-2">
        <h1 className="text-[clamp(2rem,4vw,3.35rem)] leading-[1.04] font-extrabold tracking-[-0.07em] text-foreground">{title}</h1>
        {description && <p className="text-sm leading-6 font-medium text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

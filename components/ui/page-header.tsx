import type { ReactNode } from "react";
import { CalendarDays } from "lucide-react";

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  icon: Icon = CalendarDays,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  icon?: React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-hover text-muted"><Icon size={20} aria-hidden /></span>
        <div>
        {eyebrow && (
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-text">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

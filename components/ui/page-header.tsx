import type { ReactNode } from "react";
import { CalendarDays } from "lucide-react";

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  tone = "blue",
  icon: Icon = CalendarDays,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  tone?: "blue" | "purple" | "green" | "orange" | "red" | "teal";
  icon?: React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
}) {
  const tones = {
    blue: { box: "bg-blue-soft text-blue-strong", eyebrow: "text-blue-strong" },
    purple: { box: "bg-purple-soft text-purple-strong", eyebrow: "text-purple-strong" },
    green: { box: "bg-green-soft text-green-strong", eyebrow: "text-green-strong" },
    orange: { box: "bg-orange-soft text-orange-strong", eyebrow: "text-orange-strong" },
    red: { box: "bg-red-soft text-red-strong", eyebrow: "text-red-strong" },
    teal: { box: "bg-teal-soft text-teal-strong", eyebrow: "text-teal-strong" },
  };
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tones[tone].box}`}><Icon size={20} aria-hidden /></span>
        <div>
        {eyebrow && (
          <p className={`mb-1 text-[11px] font-semibold uppercase tracking-wider ${tones[tone].eyebrow}`}>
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

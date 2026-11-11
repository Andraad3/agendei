import type { ReactNode } from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-lg border border-border bg-surface p-5 shadow-[0_1px_1px_#091E4240,0_0_1px_#091E424F] ${className}`}
    >
      {children}
    </section>
  );
}

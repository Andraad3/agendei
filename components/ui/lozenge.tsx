import type { ReactNode } from "react";

type LozengeTone = "success" | "warning" | "danger" | "info" | "neutral";

const tones: Record<LozengeTone, string> = {
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning-text",
  danger: "bg-danger-bg text-danger",
  info: "bg-info-bg text-info",
  neutral: "bg-hover text-muted",
};

export function Lozenge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: LozengeTone;
}) {
  return (
    <span
      className={`inline-flex rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

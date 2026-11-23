/** Tom semântico único do kit: Alert, Badge, Toast, StatCard e rótulos de estado leem daqui. */
export type Tom = "success" | "warning" | "danger" | "info" | "neutral";

export const TONS: Record<Tom, { suave: string; texto: string }> = {
  success: { suave: "bg-success-bg text-success", texto: "text-success" },
  warning: { suave: "bg-warning-bg text-warning-text", texto: "text-warning-text" },
  danger: { suave: "bg-danger-bg text-danger", texto: "text-danger" },
  info: { suave: "bg-info-bg text-info", texto: "text-info" },
  neutral: { suave: "bg-hover text-muted", texto: "text-muted" },
};

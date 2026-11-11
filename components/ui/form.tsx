import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export const inputClass =
  "rounded-sm border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-subtle focus:border-primary focus:outline-none";

/** Controles ocupam a largura disponível por padrão; defina fullWidth={false} para medidas fixas. */
function controlWidth(fullWidth: boolean) {
  return fullWidth ? "w-full" : "w-auto";
}

export function Input({
  fullWidth = true,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { fullWidth?: boolean }) {
  return (
    <input
      {...props}
      className={`${inputClass} ${controlWidth(fullWidth)} ${className}`}
    />
  );
}

export function Select({
  fullWidth = true,
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { fullWidth?: boolean }) {
  return (
    <select
      {...props}
      className={`${inputClass} ${controlWidth(fullWidth)} ${className}`}
    />
  );
}

export function Textarea({
  fullWidth = true,
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { fullWidth?: boolean }) {
  return (
    <textarea
      {...props}
      className={`${inputClass} min-h-24 ${controlWidth(fullWidth)} ${className}`}
    />
  );
}

export function Label({
  children,
  className = "",
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      {...props}
      className={`flex flex-col gap-1.5 text-sm font-medium text-text ${className}`}
    >
      {children}
    </label>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-text">
      {label}
      {children}
      {hint && <span className="text-xs font-normal text-subtle">{hint}</span>}
      {error && <span className="text-xs text-danger">{error}</span>}
    </label>
  );
}

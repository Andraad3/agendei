import type { ReactNode } from "react";

export const inputClass =
  "w-full rounded-sm border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-subtle focus:border-primary focus:outline-none disabled:bg-hover";

export const buttonClass =
  "inline-flex min-h-9 items-center justify-center rounded-sm bg-primary px-3 text-sm font-medium text-primary-contrast hover:bg-primary-hover disabled:opacity-60";

export const secondaryButtonClass =
  "inline-flex min-h-9 items-center justify-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-text hover:bg-hover";

/** Campo com rótulo e mensagem de erro. Pode ser usado em Server e Client Components. */
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium text-text">
      <span>{label}</span>
      {children}
      {hint && !error ? <span className="text-xs font-normal text-subtle">{hint}</span> : null}
      {error ? <span className="text-xs font-normal text-danger">{error}</span> : null}
    </label>
  );
}

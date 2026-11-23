import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

type Tamanho = "md" | "lg";

/**
 * Classes dos campos de texto: o único estilo de input do app. `lg` é o da página pública
 * (celular, texto de 16px para o iOS não dar zoom, foco na cor do negócio via `--accent`).
 * O anel de foco é o global (`:focus-visible`); aqui só a borda muda.
 */
export function campoClasse(tamanho: Tamanho = "md", fullWidth = true): string {
  const largura = fullWidth ? "w-full" : "w-auto";
  const base = "border border-border bg-surface text-text placeholder:text-subtle disabled:bg-hover read-only:bg-hover disabled:cursor-not-allowed";
  return tamanho === "lg"
    ? `${base} ${largura} min-h-12 rounded-xl px-4 text-base focus:border-[var(--accent)]`
    : `${base} ${largura} min-h-11 rounded-sm px-3 py-2 text-sm focus:border-primary sm:min-h-9`;
}

/** Para `<input>` nativos que o `Input` não cobre (por exemplo, datetime-local dentro de um Field). */
export const inputClass = campoClasse();

type ControlProps = { fullWidth?: boolean; tamanho?: Tamanho };

export function Input({
  fullWidth = true,
  tamanho = "md",
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & ControlProps) {
  return <input {...props} className={`${campoClasse(tamanho, fullWidth)} ${className}`} />;
}

export function Select({
  fullWidth = true,
  tamanho = "md",
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & ControlProps) {
  return <select {...props} className={`${campoClasse(tamanho, fullWidth)} ${className}`} />;
}

export function Textarea({
  fullWidth = true,
  tamanho = "md",
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & ControlProps) {
  return <textarea {...props} className={`${campoClasse(tamanho, fullWidth)} min-h-24 ${className}`} />;
}

export function Label({
  children,
  className = "",
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label {...props} className={`flex flex-col gap-1.5 text-sm font-medium text-text ${className}`}>
      {children}
    </label>
  );
}

/** Campo com rótulo, dica e erro. O erro substitui a dica. Funciona em Server e Client Components. */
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
      <span>{label}</span>
      {children}
      {hint && !error ? <span className="text-xs font-normal text-subtle">{hint}</span> : null}
      {error ? <span className="text-xs font-normal text-danger">{error}</span> : null}
    </label>
  );
}

import type { InputHTMLAttributes, ReactNode } from "react";

/**
 * Liga/desliga. É um checkbox nativo com role="switch": teclado (Espaço), formulário (`name`),
 * estado controlado ou não, tudo do navegador. A área clicável inclui o rótulo, com 44px de altura.
 */
export function Switch({
  rotulo,
  descricao,
  className = "",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role"> & {
  rotulo: ReactNode;
  descricao?: string;
}) {
  return (
    <label className={`inline-flex min-h-11 cursor-pointer items-center gap-3 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 ${className}`}>
      <input type="checkbox" role="switch" {...props} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-6 w-11 shrink-0 rounded-full bg-border-forte transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-surface after:shadow-sm after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--cor-foco)] motion-reduce:transition-none motion-reduce:after:transition-none"
      />
      <span className="flex min-w-0 flex-col text-sm">
        <span className="font-medium text-text">{rotulo}</span>
        {descricao && <span className="text-xs text-subtle">{descricao}</span>}
      </span>
    </label>
  );
}

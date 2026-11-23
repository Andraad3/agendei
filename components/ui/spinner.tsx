/**
 * Indicador de carregamento. Com `rotulo`, anuncia o estado (role="status"); sem ele é decorativo,
 * para uso dentro de um botão que já diz o que acontece. Com movimento reduzido o arco fica parado.
 */
export function Spinner({
  tamanho = 16,
  rotulo,
  className = "",
}: {
  tamanho?: number;
  rotulo?: string;
  className?: string;
}) {
  const svg = (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 motion-safe:animate-spin ${className}`}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
  if (!rotulo) return svg;
  return (
    <span role="status" className="inline-flex items-center gap-2">
      {svg}
      <span className="sr-only">{rotulo}</span>
    </span>
  );
}

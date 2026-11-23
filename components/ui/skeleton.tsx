/** Bloco de carregamento (decorativo). Quem o usa avisa o estado com `aria-busy` ou um texto sr-only. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`rounded-md bg-hover motion-safe:animate-pulse ${className}`} />;
}

/** Linhas de texto; a última é mais curta. */
export function SkeletonTexto({ linhas = 3, className = "" }: { linhas?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={`flex flex-col gap-2 ${className}`}>
      {Array.from({ length: linhas }, (_, i) => (
        <Skeleton key={i} className={`h-3.5 ${i === linhas - 1 && linhas > 1 ? "w-2/3" : "w-full"}`} />
      ))}
    </div>
  );
}

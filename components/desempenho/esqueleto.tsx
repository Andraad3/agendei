import { Card, Skeleton } from "@/components/ui";

/** Esqueleto do Desempenho enquanto os números carregam: mesma grade da tela pronta, sem pular. */
export function EsqueletoDoDesempenho() {
  return (
    <div aria-busy="true" className="flex flex-col gap-5">
      <span role="status" className="sr-only">Carregando o desempenho…</span>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-12" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className={`h-32 rounded-xl lg:col-span-4 ${i === 0 ? "col-span-2" : ""}`} />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 rounded-xl lg:col-span-3" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3"><Skeleton className="h-72" /></Card>
        <Card className="lg:col-span-2"><Skeleton className="h-72" /></Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><Skeleton className="h-40" /></Card>
        <Card><Skeleton className="h-40" /></Card>
      </div>
    </div>
  );
}

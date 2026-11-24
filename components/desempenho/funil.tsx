import { etapasDoFunil, larguraDaBarra, type ContagensDoFunil } from "@/lib/analytics/funil";
import { formatarFracao, formatarInteiro } from "@/lib/analytics/formato";

/**
 * Funil da reserva. Cada etapa ocupa uma fatia da altura do cartão (ele estica ao lado dos
 * gráficos): número grande, porcentagem sobre o primeiro passo e uma barra proporcional. O texto
 * repete o número e a porcentagem, sem depender da barra. Só a última etapa (a reserva) leva a cor de marca.
 */
export function Funil({ contagens }: { contagens: ContagensDoFunil }) {
  const etapas = etapasDoFunil(contagens);
  return (
    <ol className="grid grid-cols-2 gap-x-6 gap-y-5 lg:flex lg:flex-1 lg:flex-col lg:justify-between lg:gap-4" aria-label="Funil da reserva">
      {etapas.map((etapa, i) => {
        const percentual = etapa.fracao === null ? "—" : formatarFracao(etapa.fracao);
        const final = i === etapas.length - 1;
        return (
          <li key={etapa.id} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium text-muted">{etapa.rotulo}</span>
              <span className="text-xs tabular-nums text-subtle">{percentual}</span>
            </div>
            <span className="text-2xl font-semibold tabular-nums text-text">{formatarInteiro(etapa.valor)}</span>
            <div className="h-2 w-full overflow-hidden rounded-full bg-hover" aria-hidden="true">
              <div
                className={`h-full rounded-full ${final ? "bg-marca" : "bg-border-forte"}`}
                style={{ width: `${larguraDaBarra(etapa)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

import { etapasDoFunil, larguraDaBarra, type ContagensDoFunil } from "@/lib/analytics/funil";
import { formatarFracao, formatarInteiro } from "@/lib/analytics/formato";

/**
 * Funil da reserva. Cada etapa mostra o número, a porcentagem sobre o primeiro passo e uma barra
 * proporcional. O texto acessível repete o número e a porcentagem, sem depender da barra.
 */
export function Funil({ contagens }: { contagens: ContagensDoFunil }) {
  const etapas = etapasDoFunil(contagens);
  return (
    <ol className="flex flex-col gap-3" aria-label="Funil da reserva">
      {etapas.map((etapa) => {
        const percentual = etapa.fracao === null ? "—" : formatarFracao(etapa.fracao);
        return (
          <li key={etapa.id} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-text">{etapa.rotulo}</span>
              <span className="tabular-nums text-muted">
                <span className="font-semibold text-text">{formatarInteiro(etapa.valor)}</span>
                <span className="ml-2 text-xs">{percentual}</span>
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-hover" aria-hidden="true">
              <div className="h-full rounded-full bg-blue-mid" style={{ width: `${larguraDaBarra(etapa)}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

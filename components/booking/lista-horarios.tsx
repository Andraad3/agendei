import Link from "next/link";
import type { Slot } from "@/lib/availability";
import { formatarHora } from "./datas";
import { BOTAO_HORARIO } from "./estilos";
import { useMemo } from "react";

/**
 * Grade de horários. Com `hrefPara`, cada horário é um link (seletor da página, no
 * servidor); com `onEscolher`, é um botão (conflito, dentro do formulário).
 */
export function ListaHorarios({
  slots,
  fuso,
  hrefPara,
  onEscolher,
}: {
  slots: Slot[];
  fuso: string;
  hrefPara?: (slot: Slot) => string;
  onEscolher?: (slot: Slot) => void;
}) {
  const grupos = useMemo(() => {
    const limites = [
      { nome: "Manhã", inicio: 5, fim: 12, chip: "bg-yellow-soft text-yellow-strong" },
      { nome: "Tarde", inicio: 12, fim: 18, chip: "bg-orange-soft text-orange-strong" },
      { nome: "Noite", inicio: 18, fim: 24, chip: "bg-purple-soft text-purple-strong" },
    ];
    return limites.map((faixa) => ({
      nome: faixa.nome,
      chip: faixa.chip,
      slots: slots.filter((slot) => {
        const hora = Number(formatarHora(slot.start, fuso).slice(0, 2));
        return hora >= faixa.inicio && hora < faixa.fim;
      }),
    })).filter((grupo) => grupo.slots.length > 0);
  }, [slots, fuso]);
  return (
    <div className="space-y-5">
      {grupos.map((grupo) => (
        <section key={grupo.nome} aria-label={grupo.nome} className="space-y-2">
          <h2 className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${grupo.chip}`}>{grupo.nome}</h2>
          <ul className="grid grid-cols-3 gap-2 min-[360px]:grid-cols-4">
            {grupo.slots.map((slot) => {
        const rotulo = formatarHora(slot.start, fuso);
        return (
          <li key={slot.start}>
            {hrefPara ? (
              <Link href={hrefPara(slot)} className={BOTAO_HORARIO} prefetch={false}>
                {rotulo}
              </Link>
            ) : (
              <button type="button" className={BOTAO_HORARIO} onClick={() => onEscolher?.(slot)}>
                {rotulo}
              </button>
            )}
          </li>
        );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

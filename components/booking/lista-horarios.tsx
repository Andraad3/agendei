import Link from "next/link";
import type { Slot } from "@/lib/availability";
import { formatarHora } from "./datas";
import { BOTAO_HORARIO } from "./estilos";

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
  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
      {slots.map((slot) => {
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
  );
}

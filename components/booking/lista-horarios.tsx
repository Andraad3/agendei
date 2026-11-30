import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Ticket } from "@/components/marca";
import type { Slot } from "@/lib/availability";
import { formatarHora } from "./datas";

const FAIXAS = [
  { nome: "Manhã", inicio: 0, fim: 12 },
  { nome: "Tarde", inicio: 12, fim: 18 },
  { nome: "Noite", inicio: 18, fim: 24 },
];

export function ListaHorarios({ slots, fuso, hrefPara, onEscolher }: {
  slots: Slot[];
  fuso: string;
} & ({ hrefPara: (slot: Slot) => string; onEscolher?: never } | { hrefPara?: never; onEscolher: (slot: Slot) => void })) {
  const horarios = slots.map((slot) => ({ slot, rotulo: formatarHora(slot.start, fuso) }));
  const primeiro = horarios[0];

  function escolha({ slot, rotulo }: (typeof horarios)[number], destaque = false) {
    const props = {
      tom: destaque ? "papel" as const : "claro" as const,
      className: destaque
        ? "bilhete-toque w-full min-h-20 text-left"
        : "bilhete-toque w-full min-h-11 text-center font-bold tabular-nums",
      canhoto: destaque ? <ArrowRight aria-hidden="true" size={22} /> : undefined,
      children: destaque ? (
        <>
          <span className="text-sm font-bold">Próximo horário livre</span>
          <span className="font-display text-4xl font-black leading-none">{rotulo}</span>
        </>
      ) : rotulo,
    };
    return hrefPara
      ? <Ticket as={Link} href={hrefPara(slot)} prefetch={false} {...props} />
      : <Ticket as="button" type="button" onClick={() => onEscolher(slot)} {...props} />;
  }

  return (
    <div className="space-y-5">
      {primeiro && escolha(primeiro, true)}
      {FAIXAS.map(({ nome, inicio, fim }) => {
        const grupo = horarios.filter(({ rotulo }) => {
          const hora = Number(rotulo.slice(0, 2));
          return hora >= inicio && hora < fim;
        });
        if (!grupo.length) return null;
        return (
          <section key={nome} aria-label={nome} className="space-y-2">
            <h2 className="font-display text-2xl font-extrabold leading-none">{nome}</h2>
            <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {grupo.map((item) => <li key={item.slot.start}>{escolha(item)}</li>)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

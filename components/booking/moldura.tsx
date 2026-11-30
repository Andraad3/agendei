import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Ticket } from "@/components/marca";
import { Avatar, Skeleton } from "@/components/ui";
import { FundoBanner } from "./fundo-banner";
import { estiloDestaque } from "./estilos";
import { formatarPrecoCurto } from "./datas";

export function MolduraReserva({ cor, banner, tint, children }: {
  cor?: string;
  banner?: string | null;
  tint?: string | null;
  children: ReactNode;
}) {
  return (
    <main style={estiloDestaque(cor)} className="sobre-negocio relative isolate flex min-h-dvh w-full flex-1 flex-col bg-[var(--negocio-fundo)] text-[var(--negocio-texto)]">
      {banner && <FundoBanner url={banner} tint={tint ?? null} />}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-8 sm:px-8">
        {children}
      </div>
    </main>
  );
}

export function CarregandoReserva() {
  return (
    <div className="mx-auto my-12 w-[calc(100%-2rem)] max-w-2xl" aria-busy="true" aria-label="Carregando reserva">
      <Skeleton className="h-44 w-full bg-ticket/30" />
    </div>
  );
}

export function CabecalhoReserva({ nome, foto, voltar, paginaNegocio, progresso }: {
  nome: string;
  foto?: string | null;
  voltar?: string;
  paginaNegocio?: string;
  progresso?: { atual: number; total: number };
}) {
  const marca = <><Avatar name={nome} size="compact" src={foto} decorative /><span className="truncate">{nome}</span></>;
  return (
    <header className="flex min-h-14 min-w-0 items-center gap-2 border-b border-white/30">
      {voltar && (
        <Link href={voltar} aria-label="Voltar" className="grid size-11 shrink-0 place-items-center rounded-md bg-[var(--negocio-profundo)] hover:text-ticket">
          <ChevronLeft size={24} aria-hidden="true" />
        </Link>
      )}
      {paginaNegocio ? (
        <Link href={paginaNegocio} className="flex min-h-11 min-w-0 items-center gap-2 text-sm font-bold hover:underline">{marca}</Link>
      ) : <span className="flex min-w-0 items-center gap-2 text-sm font-bold">{marca}</span>}
      {progresso && (
        <div className="ml-auto flex shrink-0 flex-col gap-1 text-center text-xs font-semibold tabular-nums" aria-label={`Progresso: passo ${progresso.atual} de ${progresso.total}`}>
          <span>Passo {progresso.atual} de {progresso.total}</span>
          <div aria-hidden="true" className="flex gap-1">
            {Array.from({ length: progresso.total }, (_, index) => (
              <span key={index} className={`h-1 flex-1 rounded-full ${index < progresso.atual ? "bg-ticket" : "bg-white/40"}`} />
            ))}
          </div>
        </div>
      )}
    </header>
  );
}

export function TituloReserva({ children }: { children: ReactNode }) {
  return <h1 className="break-words font-display text-4xl font-black uppercase leading-[0.98] sm:text-6xl">{children}</h1>;
}

export function BilheteResumo({ servico, preco, profissional, quando, detalhe }: {
  servico: string;
  preco?: number;
  profissional?: string;
  quando?: string;
  detalhe?: string;
}) {
  return (
    <Ticket
      role="group"
      aria-label="Resumo da reserva"
      className="[--ticket-canhoto:6.5rem] sm:[--ticket-canhoto:8rem]"
      canhoto={preco === undefined ? undefined : (
        <span className="break-words text-center font-display text-2xl font-black leading-tight sm:text-3xl">{formatarPrecoCurto(preco)}</span>
      )}
    >
      {quando && <span className="text-sm font-bold">{quando}</span>}
      <span className="font-display text-2xl font-black leading-tight sm:text-3xl">{servico}</span>
      {(profissional || detalhe) && <span className="text-sm">{[profissional, detalhe].filter(Boolean).join(" · ")}</span>}
    </Ticket>
  );
}

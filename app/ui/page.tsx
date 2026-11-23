import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Logo, Ticket } from "@/components/marca";
import { estiloDoTema, TEMAS_NEGOCIO } from "@/lib/tema/negocio";
import { ACCENT_COLORS } from "@/lib/validation/business-profile";

export const metadata: Metadata = { title: "Referência visual", robots: { index: false } };

const CORES = [
  "page", "surface", "hover", "selected", "border", "border-forte", "text", "muted", "subtle", "primary",
  "marca", "marca-fundo", "ticket", "ticket-claro", "ticket-tinta", "success", "success-bg", "warning",
  "warning-bg", "danger", "danger-bg", "info", "info-bg",
];
const RAIOS = ["xs", "sm", "md", "lg", "xl", "2xl", "3xl"];
const SOMBRAS = ["xs", "sm", "md", "lg", "xl"];
const ESPACOS = ["espaco-gutter", "espaco-bloco", "espaco-secao"];
const MOVIMENTO = ["duracao-rapida 120ms", "duracao-media 180ms", "duracao-lenta 700ms", "ease-papel"];
const CAMADAS = ["sticky 20", "sidebar 30", "gaveta 40", "modal 50", "toast 60"];

/** Referência da identidade Bilhete. Só existe em desenvolvimento. */
export default function PaginaUi() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="grid w-full flex-1 grid-cols-1 xl:grid-cols-2">
      <Referencia modo="claro" />
      <Referencia modo="escuro" />
    </main>
  );
}

function Referencia({ modo }: { modo: "claro" | "escuro" }) {
  return (
    <div className={`tema-${modo} flex min-w-0 flex-col gap-10 bg-page p-4 text-text sm:p-8`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Logo altura={32} />
        <h1 className="font-display text-3xl font-black uppercase">Tema {modo}</h1>
      </header>

      <Secao titulo="Cor">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CORES.map((cor) => (
            <li key={cor} className="flex min-w-0 items-center gap-2 text-xs">
              <span className="size-8 shrink-0 rounded-md border border-border" style={{ background: `var(--cor-${cor})` }} />
              <code className="min-w-0 break-all">{cor}</code>
            </li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Tipografia">
        <p className="font-display text-display-md font-black leading-none">15:30</p>
        <p className="font-display text-display-sm font-extrabold leading-none">Big Shoulders Display</p>
        <p className="text-base">Instrument Sans: corte e barba com Caíque, amanhã às 9h.</p>
        <p className="text-sm text-muted">Texto secundário</p>
        <p className="text-xs text-subtle">Texto de apoio</p>
      </Secao>

      <Secao titulo="Forma e profundidade">
        <ul className="flex flex-wrap gap-3">
          {RAIOS.map((r) => (
            <li key={r} className="grid size-14 place-items-center border border-border-forte bg-surface text-xs" style={{ borderRadius: `var(--radius-${r})` }}>{r}</li>
          ))}
        </ul>
        <ul className="flex flex-wrap gap-4">
          {SOMBRAS.map((s) => (
            <li key={s} className="grid size-14 place-items-center rounded-lg bg-surface text-xs" style={{ boxShadow: `var(--shadow-${s})` }}>{s}</li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Espaço, movimento e camadas">
        <ul className="flex flex-col gap-2 text-xs">
          {ESPACOS.map((e) => (
            <li key={e} className="flex items-center gap-2"><span className="h-3 bg-muted" style={{ width: `var(--${e})` }} /><code>{e}</code></li>
          ))}
        </ul>
        <p className="text-xs text-muted">{MOVIMENTO.join(" · ")}</p>
        <p className="text-xs text-muted">z-index: {CAMADAS.join(" · ")}</p>
      </Secao>

      <Secao titulo="Logo">
        <div className="flex flex-wrap items-center gap-6">
          <Logo altura={40} />
          <Logo variante="simbolo" altura={40} />
          <Logo variante="simbolo" altura={16} />
          <span className="rounded-md bg-marca-fundo p-3 text-ticket"><Logo altura={28} /></span>
        </div>
      </Secao>

      <Secao titulo="Temas do negócio">
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ACCENT_COLORS.map((chave) => (
            <li key={chave} style={estiloDoTema(chave)} className="sobre-negocio min-w-0 rounded-lg bg-[var(--negocio-fundo)] p-3 text-[var(--negocio-texto)]">
              <p className="mb-2 font-display text-2xl font-black uppercase leading-none">{TEMAS_NEGOCIO[chave].nome}</p>
              <Ticket canhoto={<span className="font-display text-xl font-black">15:30</span>}>
                <strong className="text-sm">Corte</strong>
                <span className="text-xs">30 min</span>
              </Ticket>
              <span className="mt-2 flex rounded-md bg-surface p-1.5"><span className="rounded-sm px-2 py-1 text-xs font-semibold" style={{ background: "var(--accent)", color: "var(--accent-texto)" }}>Destaque</span></span>
            </li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Ticket">
        <Ticket canhoto={<><span className="font-display text-3xl font-black leading-none">15:30</span><span className="text-xs font-semibold">R$ 45</span></>}>
          <span className="text-xs font-semibold">Próximo horário</span>
          <strong className="text-base">Corte e barba com um nome bem comprido para testar a quebra</strong>
        </Ticket>
        <Ticket tom="claro" canhoto={<span className="font-display text-xl font-black">R$ 30</span>}>
          <strong className="text-sm">Bilhete secundário</strong>
        </Ticket>
        <Ticket as="a" href="#ticket" id="ticket" aria-label="Exemplo de bilhete com link, 15:30" canhoto={<span className="font-display text-xl font-black">15:30</span>}>
          <strong className="text-sm">Bilhete com link</strong>
        </Ticket>
        <Ticket><strong className="text-sm">Bilhete sem canhoto</strong></Ticket>
      </Secao>
    </div>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h2 className="font-display text-2xl font-extrabold uppercase">{titulo}</h2>
      {children}
    </section>
  );
}

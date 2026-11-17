"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  CalendarOff,
  ChartColumn,
  Clock3,
  ExternalLink,
  LogOut,
  Menu,
  Settings,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { sair } from "@/app/login/actions";
import { Avatar, SectionLabel } from "@/components/ui";

/**
 * Casca do painel: o do dono (`perfil="dono"`) e o do profissional (`perfil="profissional"`).
 * Os itens e os ícones ficam aqui: o servidor só passa dados serializáveis (nomes, e-mail e o
 * perfil), porque componentes de ícone não atravessam a fronteira servidor → cliente.
 */

type Tom = "blue" | "red" | "purple" | "green" | "orange" | "teal";

type Item = { href: string; label: string; Icon: LucideIcon; tom: Tom };
type Grupo = { rotulo: string; itens: Item[] };

const TONS_CLARO: Record<Tom, string> = {
  blue: "bg-blue-soft text-blue-strong",
  red: "bg-red-soft text-red-strong",
  purple: "bg-purple-soft text-purple-strong",
  green: "bg-green-soft text-green-strong",
  orange: "bg-orange-soft text-orange-strong",
  teal: "bg-teal-soft text-teal-strong",
};

const TONS_ATIVO: Record<Tom, string> = {
  blue: "bg-blue-strong",
  red: "bg-red-strong",
  purple: "bg-purple-strong",
  green: "bg-green-strong",
  orange: "bg-orange-strong",
  teal: "bg-teal-strong",
};

const GRUPOS_DO_DONO: Grupo[] = [
  {
    rotulo: "Planejamento",
    itens: [
      { href: "/painel/agenda", label: "Agenda", Icon: CalendarDays, tom: "blue" },
      { href: "/painel/bloqueios", label: "Bloqueios", Icon: CalendarOff, tom: "red" },
      { href: "/painel/desempenho", label: "Desempenho", Icon: ChartColumn, tom: "teal" },
    ],
  },
  {
    rotulo: "Negócio",
    itens: [
      { href: "/painel/servicos", label: "Serviços", Icon: BriefcaseBusiness, tom: "purple" },
      { href: "/painel/profissionais", label: "Profissionais", Icon: Users, tom: "green" },
      { href: "/painel/horarios", label: "Horários", Icon: Clock3, tom: "orange" },
    ],
  },
];

const GRUPOS_DO_PROFISSIONAL: Grupo[] = [
  {
    rotulo: "Minha rotina",
    itens: [
      { href: "/profissional/agenda", label: "Minha agenda", Icon: CalendarDays, tom: "blue" },
      { href: "/profissional/bloqueios", label: "Meus bloqueios", Icon: CalendarOff, tom: "red" },
      { href: "/profissional/horarios", label: "Meus horários", Icon: Clock3, tom: "orange" },
    ],
  },
  {
    rotulo: "Perfil",
    itens: [{ href: "/profissional/perfil", label: "Meu perfil", Icon: UserRound, tom: "teal" }],
  },
];

const ROTULOS_DO_DONO: Record<string, string> = {
  agenda: "Agenda",
  bloqueios: "Bloqueios",
  desempenho: "Desempenho",
  servicos: "Serviços",
  profissionais: "Profissionais",
  horarios: "Horários",
  configuracoes: "Configurações",
  onboarding: "Começar",
};

const ROTULOS_DO_PROFISSIONAL: Record<string, string> = {
  agenda: "Minha agenda",
  bloqueios: "Meus bloqueios",
  horarios: "Meus horários",
  perfil: "Meu perfil",
};

/** Links extras do rodapé. `icone` é uma chave, não um componente, pelo mesmo motivo. */
export type LinkExtra = { href: string; label: string; icone: "publico" | "profissional"; externo?: boolean };

export type PainelShellProps = {
  children: React.ReactNode;
  perfil: "dono" | "profissional";
  /** Nome do negócio (topo e migalhas). */
  nomeDoNegocio: string;
  /** Chave estável do avatar do negócio (o slug). */
  chaveDoNegocio: string;
  /** Foto do negócio no topo do menu (null: iniciais). */
  fotoDoNegocio?: string | null;
  /** Linha abaixo do nome no topo do menu, ex.: "Agendei" ou "Profissional · Zé". */
  subtitulo: string;
  /** Profissional logado: a própria foto aparece ao lado do subtítulo. */
  profissional?: { nome: string; chave: string; fotoUrl: string | null };
  email: string;
  linksExtras?: LinkExtra[];
};

export function PainelShell({
  children,
  perfil,
  nomeDoNegocio,
  chaveDoNegocio,
  fotoDoNegocio = null,
  subtitulo,
  profissional,
  email,
  linksExtras = [],
}: PainelShellProps) {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);
  const gaveta = useRef<HTMLElement>(null);
  const botaoMenu = useRef<HTMLButtonElement>(null);

  const grupos = perfil === "dono" ? GRUPOS_DO_DONO : GRUPOS_DO_PROFISSIONAL;
  const rotulos = perfil === "dono" ? ROTULOS_DO_DONO : ROTULOS_DO_PROFISSIONAL;
  const raiz = perfil === "dono" ? "/painel/agenda" : "/profissional/agenda";
  const configuracoesAtiva = pathname === "/painel/configuracoes";

  useEffect(() => {
    if (!aberto) return;
    const anterior = document.activeElement as HTMLElement | null;
    gaveta.current?.querySelector<HTMLElement>("a")?.focus();

    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        setAberto(false);
        botaoMenu.current?.focus();
        return;
      }
      if (evento.key !== "Tab" || !gaveta.current) return;
      const nos = [...gaveta.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled])")];
      if (nos.length === 0) return;
      const primeiro = nos[0];
      const ultimo = nos[nos.length - 1];
      if (evento.shiftKey && document.activeElement === primeiro) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primeiro.focus();
      }
    };

    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      anterior?.focus();
    };
  }, [aberto]);

  const conteudoDoMenu = (
    <>
      <div className="flex items-center gap-3 border-b border-border px-4 py-4">
        <Avatar
          name={nomeDoNegocio}
          colorKey={chaveDoNegocio}
          square
          src={fotoDoNegocio}
          style={{ backgroundColor: "var(--accent, var(--color-primary))", color: "white" }}
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{nomeDoNegocio}</p>
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-subtle">
            {profissional && (
              <Avatar name={profissional.nome} colorKey={profissional.chave} size="sm" src={profissional.fotoUrl} decorative />
            )}
            <span className="truncate">{subtitulo}</span>
          </p>
        </div>
      </div>

      <nav aria-label="Painel" className="flex-1 overflow-y-auto px-2 pb-4">
        {grupos.map((grupo) => (
          <div key={grupo.rotulo}>
            <SectionLabel>{grupo.rotulo}</SectionLabel>
            {grupo.itens.map(({ href, label, Icon, tom }) => {
              const ativo = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={ativo ? "page" : undefined}
                  className={`relative flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors ${
                    ativo
                      ? "bg-selected text-primary before:absolute before:inset-y-1 before:left-0 before:w-[3px] before:rounded-r before:bg-primary"
                      : "text-muted hover:bg-hover hover:text-text"
                  }`}
                >
                  <span
                    className={`grid size-6 place-items-center rounded-md ${
                      ativo ? `${TONS_ATIVO[tom]} text-white` : TONS_CLARO[tom]
                    }`}
                  >
                    <Icon size={15} aria-hidden="true" />
                  </span>
                  {label}
                </Link>
              );
            })}
          </div>
        ))}

        {perfil === "dono" && (
          <>
            <SectionLabel>Conta</SectionLabel>
            <Link
              href="/painel/configuracoes"
              aria-current={configuracoesAtiva ? "page" : undefined}
              className={`flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium ${
                configuracoesAtiva ? "bg-selected text-primary" : "text-muted hover:bg-hover"
              }`}
            >
              <span
                className={`grid size-6 place-items-center rounded-md ${
                  configuracoesAtiva ? "bg-teal-strong text-white" : "bg-teal-soft text-teal-strong"
                }`}
              >
                <Settings size={15} aria-hidden="true" />
              </span>
              Configurações
            </Link>
          </>
        )}
      </nav>

      <div className="border-t border-border p-3">
        <p className="truncate px-2 pb-2 text-xs text-subtle" title={email}>
          {email}
        </p>
        {linksExtras.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            {...(link.externo ? { target: "_blank", rel: "noreferrer" } : {})}
            className="flex min-h-9 items-center gap-3 rounded-sm px-3 text-sm text-muted hover:bg-hover"
          >
            {link.icone === "publico" ? <ExternalLink size={16} aria-hidden="true" /> : <UserRound size={16} aria-hidden="true" />}
            {link.label}
          </Link>
        ))}
        <form action={sair}>
          <button
            type="submit"
            className="flex min-h-9 w-full items-center gap-3 rounded-sm px-3 text-left text-sm text-muted hover:bg-hover"
          >
            <LogOut size={16} aria-hidden="true" />
            Sair
          </button>
        </form>
      </div>
    </>
  );

  const ultimo = pathname.split("/").at(-1) ?? "";
  const rotuloDaPagina = rotulos[ultimo] ?? "Painel";

  return (
    <div className="flex min-h-screen w-full bg-page">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-sidebar md:flex">
        {conteudoDoMenu}
      </aside>

      {aberto && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button aria-label="Fechar menu" className="absolute inset-0 bg-text/40" onClick={() => setAberto(false)} />
          <aside
            id="painel-mobile-menu"
            ref={gaveta}
            className="absolute inset-y-0 left-0 flex w-[min(18rem,85vw)] flex-col bg-sidebar shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <span className="text-sm font-semibold">Menu</span>
              <button aria-label="Fechar menu" onClick={() => setAberto(false)} className="rounded p-2 hover:bg-hover">
                <X size={18} />
              </button>
            </div>
            {conteudoDoMenu}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col md:ml-60">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur md:px-6">
          <button
            ref={botaoMenu}
            type="button"
            aria-label="Abrir menu"
            aria-expanded={aberto}
            aria-controls="painel-mobile-menu"
            onClick={() => setAberto(true)}
            className="rounded p-2 hover:bg-hover md:hidden"
          >
            <Menu size={19} />
          </button>
          <nav aria-label="Caminho" className="truncate text-sm text-muted">
            <Link href={raiz} className="hover:text-primary">
              Agendei
            </Link>
            <span className="px-2 text-subtle">/</span>
            <span className="font-medium text-text">{nomeDoNegocio}</span>
            <span className="px-2 text-subtle">/</span>
            <span>{rotuloDaPagina}</span>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}

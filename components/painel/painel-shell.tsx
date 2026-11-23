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
  Copy,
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
import { Logo } from "@/components/marca";
import { Avatar, Button, ButtonLink, Dropdown, SectionLabel, useToast, type ItemDropdown } from "@/components/ui";

/**
 * Casca do painel: o do dono (`perfil="dono"`) e o do profissional (`perfil="profissional"`).
 * Os itens e os ícones ficam aqui: o servidor só passa dados serializáveis (nomes, e-mail e o
 * perfil), porque componentes de ícone não atravessam a fronteira servidor → cliente.
 */

type Item = { href: string; label: string; Icon: LucideIcon };
type Grupo = { rotulo: string; itens: Item[] };

const GRUPOS_DO_DONO: Grupo[] = [
  {
    rotulo: "Dia a dia",
    itens: [
      { href: "/painel/agenda", label: "Agenda", Icon: CalendarDays },
      { href: "/painel/bloqueios", label: "Bloqueios", Icon: CalendarOff },
      { href: "/painel/desempenho", label: "Desempenho", Icon: ChartColumn },
    ],
  },
  {
    rotulo: "Negócio",
    itens: [
      { href: "/painel/servicos", label: "Serviços", Icon: BriefcaseBusiness },
      { href: "/painel/profissionais", label: "Profissionais", Icon: Users },
      { href: "/painel/horarios", label: "Horários", Icon: Clock3 },
      { href: "/painel/configuracoes", label: "Configurações", Icon: Settings },
    ],
  },
];

const GRUPOS_DO_PROFISSIONAL: Grupo[] = [
  {
    rotulo: "Minha rotina",
    itens: [
      { href: "/profissional/agenda", label: "Minha agenda", Icon: CalendarDays },
      { href: "/profissional/bloqueios", label: "Meus bloqueios", Icon: CalendarOff },
      { href: "/profissional/horarios", label: "Meus horários", Icon: Clock3 },
    ],
  },
  {
    rotulo: "Perfil",
    itens: [{ href: "/profissional/perfil", label: "Meu perfil", Icon: UserRound }],
  },
];

export type PainelShellProps = {
  children: React.ReactNode;
  perfil: "dono" | "profissional";
  /** Nome do negócio (topo do menu). */
  nomeDoNegocio: string;
  /** Chave estável do avatar do negócio (o slug). */
  chaveDoNegocio: string;
  /** Foto do negócio no topo do menu (null: iniciais). */
  fotoDoNegocio?: string | null;
  /** Linha abaixo do nome no topo do menu, ex.: "Painel do dono" ou "Profissional · Zé". */
  subtitulo: string;
  /** Profissional logado: a própria foto aparece ao lado do subtítulo e no avatar da conta. */
  profissional?: { nome: string; chave: string; fotoUrl: string | null };
  email: string;
  /** Slug da página pública (null: o negócio ainda não existe e as ações da página somem). */
  slugPublico?: string | null;
  /** Dono que também atende: ganha o atalho para a própria agenda no menu de conta. */
  agendaDeProfissional?: boolean;
};

const ITEM_DO_MENU =
  "relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors md:min-h-10";

function ItemDeNavegacao({ href, label, Icon, ativo, aoNavegar }: Item & { ativo: boolean; aoNavegar: () => void }) {
  return (
    <Link
      href={href}
      aria-current={ativo ? "page" : undefined}
      onClick={aoNavegar}
      className={`${ITEM_DO_MENU} ${
        ativo
          ? "bg-selected text-text before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-r before:bg-marca"
          : "text-muted hover:bg-hover hover:text-text"
      }`}
    >
      <Icon size={17} aria-hidden="true" className="shrink-0" />
      {label}
    </Link>
  );
}

export function PainelShell({
  children,
  perfil,
  nomeDoNegocio,
  chaveDoNegocio,
  fotoDoNegocio = null,
  subtitulo,
  profissional,
  email,
  slugPublico = null,
  agendaDeProfissional = false,
}: PainelShellProps) {
  const pathname = usePathname();
  const { notificar } = useToast();
  const [aberto, setAberto] = useState(false);
  const gaveta = useRef<HTMLElement>(null);
  const botaoMenu = useRef<HTMLButtonElement>(null);

  const grupos = perfil === "dono" ? GRUPOS_DO_DONO : GRUPOS_DO_PROFISSIONAL;
  const raiz = perfil === "dono" ? "/painel/agenda" : "/profissional/agenda";
  const estaAtivo = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const fecharGaveta = () => setAberto(false);

  useEffect(() => {
    if (!aberto) return;
    const botao = botaoMenu.current;
    (gaveta.current?.querySelector<HTMLElement>("nav a[aria-current]") ?? gaveta.current?.querySelector<HTMLElement>("nav a"))?.focus();
    // Fundo parado enquanto a gaveta está aberta.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        setAberto(false);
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
      document.body.style.overflow = overflow;
      // Ao fechar, o foco volta ao botão que abriu.
      botao?.focus();
    };
  }, [aberto]);

  async function copiarLink() {
    if (!slugPublico) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${slugPublico}`);
      notificar("Link da página copiado.", { tone: "success" });
    } catch {
      notificar("Não foi possível copiar. Use “Ver página pública” e copie o endereço.", { tone: "danger" });
    }
  }

  const itensDaConta: ItemDropdown[] = [
    ...(agendaDeProfissional ? [{ rotulo: "Minha agenda de profissional", href: "/profissional", icone: <UserRound size={16} aria-hidden="true" /> }] : []),
    ...(slugPublico ? [{ rotulo: "Ver página pública", href: `/${slugPublico}`, externo: true, icone: <ExternalLink size={16} aria-hidden="true" /> }] : []),
    { rotulo: "Sair", aoSelecionar: () => void sair(), icone: <LogOut size={16} aria-hidden="true" /> },
  ];
  const nomeDaConta = profissional?.nome ?? email.split("@")[0] ?? "Conta";

  const marca = (
    <Link href={raiz} className="inline-flex min-h-11 items-center rounded-sm text-text hover:text-marca">
      <Logo altura={20} />
    </Link>
  );

  const conteudoDoMenu = (
    <>
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Avatar
          name={nomeDoNegocio}
          colorKey={chaveDoNegocio}
          square
          src={fotoDoNegocio}
          style={{ backgroundColor: "var(--cor-primary)", color: "var(--cor-primary-contrast)" }}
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
            {grupo.itens.map((item) => (
              <ItemDeNavegacao key={item.href} {...item} ativo={estaAtivo(item.href)} aoNavegar={fecharGaveta} />
            ))}
          </div>
        ))}
      </nav>
    </>
  );

  return (
    <div className="flex min-h-screen w-full bg-page">
      <aside className="fixed inset-y-0 left-0 z-(--z-sidebar) hidden w-60 flex-col border-r border-border bg-sidebar md:flex">
        <div className="flex h-14 shrink-0 items-center border-b border-border px-4">{marca}</div>
        {conteudoDoMenu}
      </aside>

      {aberto && (
        <div className="fixed inset-0 z-(--z-gaveta) md:hidden">
          <div aria-hidden="true" className="absolute inset-0 bg-text/40" onClick={fecharGaveta} />
          <aside
            id="painel-mobile-menu"
            ref={gaveta}
            role="dialog"
            aria-modal="true"
            aria-label="Menu do painel"
            className="absolute inset-y-0 left-0 flex w-[min(18rem,85vw)] flex-col bg-sidebar shadow-xl"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-border pl-4 pr-2">
              {marca}
              <Button variant="subtle" size="icon" aria-label="Fechar menu" onClick={fecharGaveta}>
                <X size={18} aria-hidden="true" />
              </Button>
            </div>
            {conteudoDoMenu}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col md:ml-60">
        <header className="sticky top-0 z-(--z-sticky) flex h-14 items-center gap-1 border-b border-border bg-surface/95 px-2 backdrop-blur sm:gap-2 md:justify-end md:px-6">
          <Button
            ref={botaoMenu}
            type="button"
            variant="subtle"
            size="icon"
            aria-label="Abrir menu"
            aria-expanded={aberto}
            aria-controls="painel-mobile-menu"
            onClick={() => setAberto(true)}
            className="md:hidden"
          >
            <Menu size={19} aria-hidden="true" />
          </Button>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold md:hidden">{nomeDoNegocio}</span>

          {slugPublico && (
            <>
              <Button type="button" variant="default" aria-label="Copiar link da página" onClick={copiarLink} className="max-md:size-11 max-md:px-0">
                <Copy size={16} aria-hidden="true" />
                <span className="max-md:hidden">Copiar link</span>
              </Button>
              <ButtonLink
                href={`/${slugPublico}`}
                variant="subtle"
                target="_blank"
                rel="noreferrer"
                aria-label="Abrir página pública"
                className="max-md:size-11 max-md:px-0"
              >
                <ExternalLink size={16} aria-hidden="true" />
                <span className="max-md:hidden">Abrir página</span>
              </ButtonLink>
            </>
          )}

          <Dropdown
            aria-label="Menu da conta"
            variant="subtle"
            size="icon"
            alinhar="fim"
            itens={itensDaConta}
            cabecalho={
              <>
                <span className="block text-xs text-subtle">Conectado como</span>
                <span className="block truncate text-sm font-medium text-text" title={email}>{email}</span>
              </>
            }
            rotulo={
              profissional ? (
                <Avatar name={profissional.nome} colorKey={profissional.chave} size="compact" src={profissional.fotoUrl} decorative />
              ) : (
                <Avatar name={nomeDaConta} size="compact" decorative />
              )
            }
          />
        </header>
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

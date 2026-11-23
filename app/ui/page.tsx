import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { CalendarDays, Plus } from "lucide-react";
import { Logo, Ticket } from "@/components/marca";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  DataTable,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  SkeletonTexto,
  Spinner,
  StatCard,
  Textarea,
  type ColunaDaTabela,
  type ButtonVariant,
  type Tom,
} from "@/components/ui";
import { DemosInterativas } from "./demos";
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

      <Componentes />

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

const VARIANTES: ButtonVariant[] = ["primary", "default", "subtle", "danger", "danger-subtle", "danger-ghost", "link"];
const TONS_DEMO: Tom[] = ["success", "warning", "danger", "info", "neutral"];

type LinhaDemo = { servico: string; reservas: number; receita: string };
const LINHAS: LinhaDemo[] = [
  { servico: "Corte", reservas: 42, receita: "R$ 1.890" },
  { servico: "Barba", reservas: 28, receita: "R$ 980" },
  { servico: "Corte e barba com um nome bem comprido", reservas: 17, receita: "R$ 1.020" },
];
const COLUNAS: ColunaDaTabela<LinhaDemo>[] = [
  { id: "servico", cabecalho: "Serviço", principal: true, celula: (l) => l.servico },
  { id: "reservas", cabecalho: "Reservas", alinhar: "direita", celula: (l) => l.reservas },
  { id: "receita", cabecalho: "Receita", alinhar: "direita", celula: (l) => l.receita },
];

function Componentes() {
  return (
    <>
      <Secao titulo="Botões">
        <div className="flex flex-wrap items-center gap-2">
          {VARIANTES.map((v) => <Button key={v} variant={v}>{v}</Button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm">Pequeno</Button>
          <Button>Médio</Button>
          <Button size="icon" variant="default" aria-label="Adicionar"><Plus size={16} aria-hidden="true" /></Button>
          <Button disabled>Desabilitado</Button>
          <Button loading>Carregando</Button>
          <ButtonLink href="#botoes" variant="default">ButtonLink</ButtonLink>
        </div>
        <p className="text-xs text-muted">Página pública (alvo de 44px; tema do negócio):</p>
        <div className="sobre-negocio flex max-w-sm flex-col gap-2 rounded-lg bg-[var(--negocio-fundo)] p-3" style={estiloDoTema("pink")}>
          <Button variant="ticket" className="w-full">Confirmar reserva</Button>
          <Button variant="ticket-perigo" className="w-full">Cancelar reserva</Button>
          <Button variant="pilula">pilula</Button>
          <Button variant="servico">servico</Button>
          <Button variant="opcao">opcao</Button>
          <div className="grid grid-cols-4 gap-2"><Button variant="horario">09:00</Button><Button variant="horario">09:30</Button></div>
        </div>
      </Secao>

      <Secao titulo="Campos">
        <div className="grid max-w-md gap-3">
          <Field label="Nome" hint="Como aparece na página."><Input placeholder="Barbearia do Zé" /></Field>
          <Field label="Com erro" error="Informe pelo menos 3 letras."><Input defaultValue="ab" aria-invalid="true" /></Field>
          <Field label="Desabilitado"><Input defaultValue="Não editável" disabled /></Field>
          <Field label="Fuso"><Select defaultValue="b"><option value="a">America/Recife</option><option value="b">America/Sao_Paulo</option></Select></Field>
          <Field label="Bio"><Textarea placeholder="Conte sobre o negócio" /></Field>
          <Field label="Tamanho lg (página pública)"><Input tamanho="lg" placeholder="Seu nome" /></Field>
        </div>
      </Secao>

      <Secao titulo="Alertas">
        <div className="flex max-w-md flex-col gap-2">
          {TONS_DEMO.map((t) => <Alert key={t} tone={t} titulo={t === "danger" ? "Não foi possível salvar" : undefined} icone={t !== "neutral"}>Mensagem de exemplo no tom {t}.</Alert>)}
          <Alert tone="warning" tamanho="lg">Tamanho lg, usado na página pública.</Alert>
          <Alert tone="danger" inline>Erro em linha, para um campo.</Alert>
        </div>
      </Secao>

      <Secao titulo="Badge e avatar">
        <div className="flex flex-wrap items-center gap-2">
          {TONS_DEMO.map((t) => <Badge key={t} tone={t}>{t}</Badge>)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name="Caíque Silva" size="sm" />
          <Avatar name="Caíque Silva" size="compact" />
          <Avatar name="Marina Costa" colorKey="teal" />
          <Avatar name="Zé" square colorKey="orange" />
          <Avatar name="Ana Paula Souza" size="lg" colorKey="magenta" />
        </div>
      </Secao>

      <Secao titulo="StatCard">
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <StatCard as="li" rotulo="Reservas" valor="128" variacao={<p className="mt-2 text-xs font-medium text-success">+12% vs. 30 dias anteriores</p>} apoio="Criadas no período." />
          <StatCard as="li" rotulo="Receita perdida" valor="R$ 240" variacao={<p className="mt-2 text-xs font-medium text-danger">+8% vs. 30 dias anteriores</p>} />
        </ul>
      </Secao>

      <Secao titulo="DataTable">
        <p className="text-xs text-muted">Rolar (padrão): rola dentro do quadro no celular.</p>
        <DataTable legenda="Serviços (exemplo, rolar)" colunas={COLUNAS} linhas={LINHAS} chave={(l) => l.servico} />
        <p className="text-xs text-muted">Empilhar: cada linha vira um bloco no celular.</p>
        <DataTable legenda="Serviços (exemplo, empilhar)" colunas={COLUNAS} linhas={LINHAS} chave={(l) => l.servico} responsivo="empilhar" />
        <DataTable legenda="Vazia" colunas={COLUNAS} linhas={[]} chave={(l) => l.servico} vazio={<p className="text-sm text-muted">Estado vazio: nenhuma linha.</p>} />
      </Secao>

      <Secao titulo="Carregando">
        <div className="flex items-center gap-4">
          <Spinner tamanho={16} /><Spinner tamanho={24} rotulo="Carregando horários" /><Spinner tamanho={32} />
        </div>
        <div className="flex max-w-md flex-col gap-3" aria-busy="true">
          <Skeleton className="h-6 w-1/2" />
          <SkeletonTexto linhas={3} />
          <Skeleton className="h-24" />
        </div>
      </Secao>

      <Secao titulo="Card, cabeçalho e estado vazio">
        <PageHeader title="Título da página" description="Descrição curta." icon={CalendarDays} actions={<Button size="sm">Ação</Button>} />
        <Card>Conteúdo de um Card.</Card>
        <EmptyState icon={<CalendarDays aria-hidden="true" />} title="Nada por aqui" description="Quando houver reservas, elas aparecem aqui." action={<Button size="sm">Criar</Button>} />
      </Secao>

      <Secao titulo="Interativos">
        <DemosInterativas />
      </Secao>
    </>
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

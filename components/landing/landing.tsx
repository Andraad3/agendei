import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, ChartNoAxesColumn, Globe2, MailCheck, UserRound, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/marca";
import { ButtonLink } from "@/components/ui";
import { CAPTURAS, caminhoDaCaptura } from "@/lib/landing/capturas";

const REPOSITORIO = "https://github.com/Andraad3/agendei";

const PASSOS = [
  {
    titulo: "Você cria a página",
    texto: "Cadastra serviços, profissionais e o horário de funcionamento. A página pública já fica pronta, com um link para compartilhar.",
  },
  {
    titulo: "O cliente reserva",
    texto: "Escolhe o serviço, o profissional e um horário livre, e informa nome, telefone e e-mail. Não precisa criar conta.",
  },
  {
    titulo: "A agenda atualiza",
    texto: "A reserva aparece na agenda aberta na hora, e o horário some para os outros clientes. O lembrete sai 24 horas antes.",
  },
] as const;

const RECURSOS: { Icone: LucideIcon; titulo: string; texto: string }[] = [
  {
    Icone: Globe2,
    titulo: "Página no estilo Linktree",
    texto: "Banner de fundo, serviços com foto, duração e preço, e botões de WhatsApp e Instagram. Um link para tudo.",
  },
  {
    Icone: CalendarDays,
    titulo: "Agenda em tempo real",
    texto: "Dia e semana. Reservas novas aparecem sem recarregar a página, e o dono marca as faltas direto na agenda.",
  },
  {
    Icone: MailCheck,
    titulo: "Lembretes por e-mail",
    texto: "Confirmação na hora da reserva e lembrete 24 horas antes, com link para cancelar ou remarcar sem login.",
  },
  {
    Icone: UserRound,
    titulo: "Painel do profissional",
    texto: "Cada profissional entra com a própria conta, vê só a própria agenda e cria os próprios bloqueios de horário.",
  },
  {
    Icone: ChartNoAxesColumn,
    titulo: "Desempenho",
    texto: "Visitas, cliques, funil da reserva e receita realizada, prevista e perdida. Sem cookies e sem guardar IP.",
  },
];

const STACK = [
  { termo: "Next.js 16 com App Router", detalhe: "React 19 e TypeScript. Cache Components: a casca das páginas é pré-renderizada, e o que depende da sessão ou do banco chega em streaming." },
  { termo: "PostgreSQL 17", detalhe: "Migrations versionadas em db/migrations, com um migrador próprio. Driver postgres, sem ORM." },
  { termo: "Tempo real", detalhe: "Um trigger faz NOTIFY só com os ids; o servidor escuta com LISTEN e envia por Server-Sent Events." },
  { termo: "Fila de jobs no próprio banco", detalhe: "Lembretes e e-mails em uma tabela jobs, consumida por um worker com FOR UPDATE SKIP LOCKED, backoff e tentativas." },
  { termo: "Segurança", detalhe: "Senha com argon2id. Sessão em cookie httpOnly, com só o hash guardado no banco. Validação com Zod." },
  { termo: "Isolamento entre negócios", detalhe: "Row Level Security por papel: o app troca de papel em cada transação com SET LOCAL ROLE." },
  { termo: "Testes", detalhe: "Vitest para a unidade e para o banco, e Playwright para o fluxo completo no Chromium." },
  { termo: "Infraestrutura", detalhe: "Docker Compose com Postgres, migrador, app, worker e Caddy, que cuida do HTTPS." },
] as const;

const PROVAS = [
  {
    titulo: "Dois horários que se sobrepõem não passam",
    texto: "Uma restrição EXCLUDE USING gist no próprio Postgres impede duas reservas confirmadas para o mesmo profissional, qualquer que seja a ordem em que as requisições chegam.",
  },
  {
    titulo: "Concorrência testada de verdade",
    texto: "Um teste dispara reservas simultâneas no mesmo horário e verifica que exatamente uma é confirmada (tests/db/concurrency.test.ts).",
  },
  {
    titulo: "E-mail sem duplicata",
    texto: "A chave de idempotência do job faz o mesmo lembrete não ser inserido nem enviado duas vezes, mesmo se o worker reiniciar.",
  },
  {
    titulo: "CI em cada alteração",
    texto: "GitHub Actions roda lint, typecheck, testes unitários, testes de banco, E2E no Chromium e um smoke test da stack Docker com Caddy.",
  },
] as const;

/** Botões das duas ações da landing. A demo da página pública e o painel são as provas do produto. */
function AcoesPrincipais({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row ${className}`}>
      <ButtonLink href="/navalha-do-odair" variant="ticket" size="lg" className="w-full justify-center whitespace-nowrap sm:w-auto">
        Ver página de exemplo
        <ArrowRight size={18} aria-hidden="true" />
      </ButtonLink>
      <ButtonLink href="/login" variant="default" size="lg" className="w-full justify-center whitespace-nowrap sm:w-auto">
        Abrir painel demo
      </ButtonLink>
    </div>
  );
}

export function Cabecalho() {
  return (
    <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
      <Link href="/" className="inline-flex min-h-11 items-center" aria-label="Agendei, início">
        <Logo altura={26} decorativo />
      </Link>
      <nav aria-label="Principal" className="flex items-center gap-2">
        <ButtonLink href="/login" variant="subtle" size="md">
          Entrar
        </ButtonLink>
        <ButtonLink href="/cadastro" variant="default" size="md">
          Criar conta
        </ButtonLink>
      </nav>
    </header>
  );
}

export function Hero() {
  const phone = CAPTURAS.publica;
  const agenda = CAPTURAS.agenda;
  return (
    <section className="mx-auto grid w-full max-w-6xl gap-12 px-5 pb-16 pt-10 md:grid-cols-[1fr_1.1fr] md:items-center md:pb-24 md:pt-16">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-marca">Agendamento online para o seu negócio</p>
        <h1 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
          Agenda online para negócios de horário marcado
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-8 text-muted">
          O Agendei dá ao seu negócio uma página pública de reservas e uma agenda que se atualiza sozinha, sem vai e volta no WhatsApp.
        </p>
        <AcoesPrincipais className="mt-8" />
        <p className="mt-4 text-sm text-subtle">
          A página de exemplo é da Navalha do Odair, uma barbearia fictícia, com dados de teste.
        </p>
      </div>

      {/* Desktop: o painel é a peça principal, atrás; o celular fica sobreposto à frente, embaixo à esquerda. */}
      <div className="relative flex justify-center sm:block">
        <Image
          src={caminhoDaCaptura("agenda")}
          alt="Agenda do painel num dia cheio, com as reservas dos três profissionais distribuídas em grade de horas"
          width={agenda.largura}
          height={agenda.altura}
          sizes="(min-width: 768px) 560px, 540px"
          className="hidden h-auto w-full rounded-xl border border-border shadow-lg sm:block"
        />
        <Image
          src={caminhoDaCaptura("publica")}
          alt="Página pública da Navalha do Odair no celular, com a lista de serviços e o botão para reservar"
          width={phone.largura}
          height={phone.altura}
          priority
          sizes="(min-width: 768px) 210px, 180px"
          className="relative h-auto w-[180px] rounded-[1.5rem] border border-border shadow-xl md:w-[200px] sm:absolute sm:bottom-6 sm:left-0 sm:w-[38%] sm:max-w-[210px]"
        />
      </div>
    </section>
  );
}

export function ComoFunciona() {
  return (
    <section aria-labelledby="como-funciona" className="border-t border-border">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:py-20">
        <h2 id="como-funciona" className="text-3xl font-semibold tracking-tight">
          Como funciona
        </h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
          {PASSOS.map((passo, indice) => (
            <li key={passo.titulo} className="border-t-2 border-text pt-5">
              <p className="font-display text-4xl font-black leading-none text-marca" aria-hidden="true">
                {indice + 1}
              </p>
              <h3 className="mt-3 text-xl font-semibold">{passo.titulo}</h3>
              <p className="mt-2 text-base leading-7 text-muted">{passo.texto}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Recursos() {
  const desempenho = CAPTURAS.desempenho;
  return (
    <section aria-labelledby="recursos" className="border-t border-border bg-surface">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:py-20">
        <h2 id="recursos" className="text-3xl font-semibold tracking-tight">
          O que tem dentro
        </h2>
        <div className="mt-10 grid gap-12 md:grid-cols-[1fr_1.1fr] md:items-start md:gap-14">
          <ul className="divide-y divide-border border-y border-border">
            {RECURSOS.map(({ Icone, titulo, texto }) => (
              <li key={titulo} className="flex gap-4 py-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-hover text-muted" aria-hidden="true">
                  <Icone size={20} />
                </span>
                <div className="min-w-0">
                  <h3 className="font-semibold">{titulo}</h3>
                  <p className="mt-1 text-sm leading-6 text-muted">{texto}</p>
                </div>
              </li>
            ))}
          </ul>
          <figure className="min-w-0">
            <Image
              src={caminhoDaCaptura("desempenho")}
              alt="Painel de desempenho com receita, visitas e o funil de reservas dos últimos 30 dias"
              width={desempenho.largura}
              height={desempenho.altura}
              sizes="(min-width: 768px) 55vw, 100vw"
              className="h-auto w-full rounded-xl border border-border shadow-md"
            />
            <figcaption className="mt-3 text-sm text-subtle">Desempenho do painel, com dados da demonstração.</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

export function PorDentro() {
  return (
    <section aria-labelledby="por-dentro" className="border-t border-border">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:py-20">
        <h2 id="por-dentro" className="text-3xl font-semibold tracking-tight">
          Por dentro
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
          Além da tela, o repositório mostra como o sistema foi feito. Cada item abaixo existe no código.
        </p>

        <dl className="mt-10 grid gap-x-10 gap-y-7 md:grid-cols-2">
          {STACK.map(({ termo, detalhe }) => (
            <div key={termo} className="border-l-2 border-border pl-4">
              <dt className="font-semibold">{termo}</dt>
              <dd className="mt-1 text-sm leading-6 text-muted">{detalhe}</dd>
            </div>
          ))}
        </dl>

        <h3 className="mt-16 text-xl font-semibold">Provas técnicas</h3>
        <ul className="mt-6 grid gap-6 md:grid-cols-2">
          {PROVAS.map((prova) => (
            <li key={prova.titulo} className="rounded-lg border border-border bg-surface p-5">
              <h4 className="font-semibold">{prova.titulo}</h4>
              <p className="mt-2 text-sm leading-6 text-muted">{prova.texto}</p>
            </li>
          ))}
        </ul>

        <p className="mt-10">
          <a
            href={REPOSITORIO}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-text underline decoration-marca decoration-2 underline-offset-4 hover:text-marca"
          >
            Ver o código no GitHub
            <span className="sr-only">(abre em nova aba)</span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </p>
      </div>
    </section>
  );
}

export function ChamadaFinal() {
  return (
    <section aria-labelledby="experimente" className="border-t border-border bg-surface">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 text-center md:py-20">
        <h2 id="experimente" className="text-3xl font-semibold tracking-tight">
          Experimente sem criar conta
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-muted">
          Escolha um horário como um cliente faria, ou entre no painel com a conta de demonstração e veja a agenda se atualizar.
        </p>
        <AcoesPrincipais className="mx-auto mt-8 max-w-xl" />
        <p className="mt-4 text-sm text-subtle">A página de exemplo é da Navalha do Odair, uma barbearia fictícia, com dados de teste.</p>
      </div>
    </section>
  );
}

export function Rodape() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between">
        <div className="max-w-sm">
          <Link href="/" className="inline-flex min-h-11 items-center" aria-label="Agendei, início">
            <Logo altura={22} decorativo />
          </Link>
          <p className="mt-1 text-sm leading-6 text-muted">Projeto de portfólio. Agendamento online para negócios de horário marcado.</p>
        </div>
        <nav aria-label="Rodapé">
          <ul className="flex flex-wrap gap-x-1 gap-y-1">
            <li>
              <Link href="/navalha-do-odair" className="inline-flex min-h-11 items-center rounded-sm px-3 text-sm font-medium text-text hover:bg-hover">
                Página da demonstração
              </Link>
            </li>
            <li>
              <Link href="/login" className="inline-flex min-h-11 items-center rounded-sm px-3 text-sm font-medium text-text hover:bg-hover">
                Painel de demonstração
              </Link>
            </li>
            <li>
              <a
                href={REPOSITORIO}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded-sm px-3 text-sm font-medium text-text hover:bg-hover"
              >
                Repositório no GitHub
                <span className="sr-only"> (abre em nova aba)</span>
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}

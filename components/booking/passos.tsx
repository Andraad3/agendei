import type { ReactNode } from "react";
import Link from "next/link";
import { Avatar, ButtonLink } from "@/components/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Slot } from "@/lib/availability";
import { AvisoFuso } from "./aviso-fuso";
import { formatarDuracao, formatarPreco, nomeDoFuso, rotuloDia, diaLocal } from "./datas";
import { FormularioReserva } from "./formulario-reserva";
import { ListaHorarios } from "./lista-horarios";
import { BOTAO_OPCAO, BOTAO_SERVICO, CARTAO, estiloDestaque } from "./estilos";
import { montarUrl, type ParamsReserva } from "./rotas";
import { colorFor, colorsForOrderedKeys } from "@/components/ui/avatar";
import { Scissors, Sparkles, BriefcaseBusiness } from "lucide-react";
import { FotoComFallback } from "@/components/ui/foto-com-fallback";
import { GaleriaServico, type FotoDaGaleria } from "./galeria-servico";

export type Servico = { id: string; name: string; duration_minutes: number; price_cents: number };
export type Profissional = { id: string; name: string; fotoUrl?: string | null };

/** Posição do passo no fluxo, para o indicador "Passo x de y". */
export type Progresso = { atual: number; total: number };

/**
 * Base comum dos passos. `caminho` é a URL do fluxo (ver rotas.ts), então o mesmo seletor
 * serve à página pública (`/[slug]`) e à remarcação (`/reserva/[token]/remarcar`).
 */
type Base = { caminho: string; nomeNegocio: string; fuso: string; progresso?: Progresso; accentColor?: string; paginaNegocio?: string };

const PROGRESSO_PADRAO_TOTAL = 4;

function progressoDo(padrao: number, progresso?: Progresso): Progresso {
  return progresso ?? { atual: padrao, total: PROGRESSO_PADRAO_TOTAL };
}

function Cabecalho({
  nomeNegocio,
  progresso,
  titulo,
  voltar,
  accentColor,
  compact = false,
  paginaNegocio,
}: {
  nomeNegocio: string;
  progresso: Progresso;
  titulo: string;
  voltar?: string;
  accentColor?: string;
  compact?: boolean;
  paginaNegocio?: string;
}) {
  return (
    <header className="space-y-2">
      {compact ? (
        <Link href={paginaNegocio ?? voltar?.split("?")[0] ?? caminhoVolta(voltar)} className="flex min-h-8 items-center gap-2 text-sm font-medium text-muted underline-offset-2 hover:underline">
          <Avatar name={nomeNegocio} size="compact" decorative style={{ backgroundColor: corPaleta(accentColor), color: "white" }} />{nomeNegocio}
        </Link>
      ) : null}
      {voltar && (
        <ButtonLink href={voltar} aria-label="Voltar" variant="subtle" className="min-h-10 justify-start px-0 underline-offset-2 hover:underline">
          <ChevronLeft className="size-4" /> Voltar
        </ButtonLink>
      )}
      <div aria-label={`Progresso: passo ${progresso.atual} de ${progresso.total}`} className="flex gap-1.5">
        {Array.from({ length: progresso.total }, (_, index) => <span key={index} className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: index < progresso.atual ? corPaleta(accentColor) : "#e4e4e7" }} />)}
      </div>
      <p className="text-sm font-medium text-subtle">
        Passo {progresso.atual} de {progresso.total}
      </p>
      <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
    </header>
  );
}

/**
 * Escolha do serviço. Com fotos (página pública), a primeira foto de cada serviço vira a miniatura
 * do botão; sem foto, segue o ícone colorido. O nome do link não muda: a imagem é decorativa aqui.
 */
export function PassoServico({
  caminho,
  nomeNegocio,
  servicos,
  progresso,
  accentColor,
  fotos,
}: Base & { servicos: Servico[]; fotos?: Record<string, FotoDaGaleria[]> }) {
  void nomeNegocio;
  void progresso;
  const serviceColors = colorsForOrderedKeys(servicos.map((service) => service.id));
  return (
    <div style={estiloDestaque(accentColor)} className="space-y-5">
      <h2 className="text-lg font-semibold text-text">Agende um horário</h2>
      {servicos.length === 0 ? (
        <Vazio>Este negócio ainda não tem serviços disponíveis.</Vazio>
      ) : (
        <ul className="space-y-3">
          {servicos.map((s) => (
            <li key={s.id}>
              <Link href={montarUrl(caminho, { servico: s.id })} className={BOTAO_SERVICO} data-evento="service_click" data-servico={s.id}>
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <span className={`grid size-12 shrink-0 place-items-center overflow-hidden rounded-full ${corSuave(serviceColors.get(s.id) ?? colorFor(s.id))}`} aria-hidden="true">
                    {fotos?.[s.id]?.[0] ? (
                      <FotoComFallback src={fotos[s.id][0].url} alt="" tamanho={48} className="size-full object-cover" fallback={iconeServico(s.name)} />
                    ) : (
                      iconeServico(s.name)
                    )}
                  </span>
                  <span className="min-w-0 space-y-0.5">
                  <span className="line-clamp-2 text-lg font-semibold leading-tight">{s.name}</span>
                  <span className="block text-sm text-subtle">{formatarDuracao(s.duration_minutes)}<span className="sr-only"> · </span></span>
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${corSuave(serviceColors.get(s.id) ?? colorFor(s.id))}`}>{formatarPreco(s.price_cents)}</span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-subtle" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function caminhoVolta(voltar?: string) { return voltar ?? "/"; }

function corSuave(color: ReturnType<typeof colorFor>) {
  const colors = { blue: "bg-blue-soft text-blue-strong", purple: "bg-purple-soft text-purple-strong", magenta: "bg-magenta-soft text-magenta-strong", red: "bg-red-soft text-red-strong", orange: "bg-orange-soft text-orange-strong", yellow: "bg-yellow-soft text-yellow-strong", green: "bg-green-soft text-green-strong", teal: "bg-teal-soft text-teal-strong" };
  return colors[color];
}

function iconeServico(nome: string) {
  if (/corte|barba|cabelo/i.test(nome)) return <Scissors size={18} />;
  if (/beleza|unha|pele|spa/i.test(nome)) return <Sparkles size={18} />;
  return <BriefcaseBusiness size={18} />;
}

function proximoDia(dia: string): string {
  const [ano, mes, numero] = dia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, numero + 1)).toISOString().slice(0, 10);
}

function corPaleta(color?: string): string {
  const palette: Record<string, string> = { blue: "#2563eb", green: "#16a34a", purple: "#9333ea", orange: "#ea580c", pink: "#db2777", teal: "#0d9488" };
  return color ? palette[color] ?? palette.blue : palette.blue;
}

export function PassoProfissional({
  caminho,
  nomeNegocio,
  servico,
  profissionais,
  progresso,
  voltar: voltarPersonalizado,
  accentColor,
  paginaNegocio,
  galeria,
}: Base & { servico: Servico; profissionais: Profissional[]; voltar?: string; galeria?: FotoDaGaleria[] }) {
  const staffColors = colorsForOrderedKeys(profissionais.map((person) => person.id));
  const voltar = voltarPersonalizado ?? montarUrl(caminho);
  const params: ParamsReserva = { servico: servico.id };
  return (
    <div style={estiloDestaque(accentColor)} className="contents">
      <Cabecalho
        nomeNegocio={nomeNegocio}
        accentColor={accentColor}
        progresso={progressoDo(2, progresso)}
        titulo={`Quem faz ${servico.name.toLowerCase()}?`}
        voltar={voltar}
        compact
        paginaNegocio={paginaNegocio}
      />
      {galeria && galeria.length > 0 && <GaleriaServico fotos={galeria} nomeServico={servico.name} />}
      <ResumoSelecoes caminho={caminho} servicoNome={servico.name} duracao={servico.duration_minutes} />
      <ul className="space-y-3">
        <li>
          <Link href={montarUrl(caminho, { ...params, profissional: "any" })} className={BOTAO_OPCAO}>
            <span>
              <span className="block text-lg font-semibold">Qualquer profissional</span>
              <span className="block text-sm text-subtle">Mais horários disponíveis</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-subtle" />
          </Link>
        </li>
        {profissionais.map((p) => (
          <li key={p.id}>
            <Link href={montarUrl(caminho, { ...params, profissional: p.id })} className={BOTAO_OPCAO}>
              <span className="flex items-center gap-3 text-lg font-semibold"><Avatar name={p.name} colorKey={staffColors.get(p.id) ?? p.id} size="compact" src={p.fotoUrl} decorative />{p.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PassoDia({
  caminho,
  nomeNegocio,
  fuso,
  params,
  dias,
  voltar,
  progresso,
  accentColor,
  paginaNegocio,
  resumoServico,
  resumoProfissional,
}: Base & { params: ParamsReserva; dias: string[]; voltar: string; resumoServico?: string; resumoProfissional?: string }) {
  const hojeKey = diaLocal(new Date(), fuso);
  const amanhaKey = proximoDia(hojeKey);
  return (
    <div style={estiloDestaque(accentColor)} className="contents">
      <Cabecalho nomeNegocio={nomeNegocio} accentColor={accentColor} progresso={progressoDo(3, progresso)} titulo="Escolha o dia" voltar={voltar} compact paginaNegocio={paginaNegocio} />
      <ResumoSelecoes caminho={caminho} servicoNome={resumoServico} profissionalNome={resumoProfissional} />
      <ul className="flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 pb-2 pr-6">
        {dias.map((dia, index) => {
          const r = rotuloDia(dia);
          const anterior = index > 0 ? rotuloDia(dias[index - 1]) : null;
          const marcado = dia === hojeKey ? "Hoje" : dia === amanhaKey ? "Amanhã" : r.semana;
          return (
            <li key={dia} className="relative shrink-0 snap-start pt-6">
              {(!anterior || anterior.mes !== r.mes) && (
                <p className="absolute inset-x-0 top-0 whitespace-nowrap text-center text-xs font-medium capitalize text-muted">
                  {new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(new Date(`${dia}T12:00:00Z`))}
                </p>
              )}
              <Link
                href={montarUrl(caminho, { ...params, dia })}
                className={`flex min-h-16 min-w-14 flex-col items-center justify-center rounded-2xl border text-center transition active:scale-[.97] ${dia === hojeKey ? "border-[var(--accent,#2563eb)] bg-selected text-text" : "border-border bg-surface text-text hover:border-[var(--accent,#2563eb)]"}`}
              >
                <span className="text-[10px] uppercase text-subtle">{marcado}</span>
                <span className="text-lg font-semibold tabular-nums">{r.numero}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted">Mostrando os próximos 14 dias ({nomeDoFuso(fuso)}).</p>
    </div>
  );
}

export function PassoHorario({
  caminho,
  nomeNegocio,
  fuso,
  params,
  dia,
  slots,
  aviso,
  voltar,
  progresso,
  accentColor,
  resumoServico,
  resumoProfissional,
  paginaNegocio,
}: Base & {
  params: ParamsReserva;
  dia: string;
  slots: Slot[];
  aviso?: string;
  voltar: string;
  resumoServico?: string;
  resumoProfissional?: string;
}) {
  return (
    <div style={estiloDestaque(accentColor)} className="contents">
      <Cabecalho nomeNegocio={nomeNegocio} accentColor={accentColor} progresso={progressoDo(3, progresso)} titulo="Escolha o horário" voltar={voltar} compact paginaNegocio={paginaNegocio} />
      <ResumoSelecoes caminho={caminho} dia={dia} servicoNome={resumoServico} profissionalNome={resumoProfissional} />
      {aviso && (
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-base text-amber-900">
          {aviso}
        </p>
      )}
      <AvisoFuso fuso={fuso} nomeFuso={nomeDoFuso(fuso)} />
      {slots.length === 0 ? (
        <Vazio>
          Nenhum horário livre neste dia.{" "}
          <Link href={montarUrl(caminho, { servico: params.servico, profissional: params.profissional })} className="underline">
            Escolher outro dia
          </Link>
        </Vazio>
      ) : (
        <ListaHorarios
          slots={slots}
          fuso={fuso}
          hrefPara={(slot) => montarUrl(caminho, { ...params, dia, inicio: slot.start })}
        />
      )}
    </div>
  );
}

export function PassoDados({
  slug,
  nomeNegocio,
  fuso,
  servico,
  profissional,
  nomeProfissional,
  dia,
  inicio,
  candidatos,
  urlHorarios,
  progresso,
  accentColor,
  paginaNegocio,
}: Base & {
  /** Só o formulário público de reserva usa o slug (a Server Action de reserva). */
  slug: string;
  servico: Servico;
  profissional: string;
  nomeProfissional: string;
  dia: string;
  inicio: string;
  candidatos: string[];
  urlHorarios: string;
}) {
  return (
    <div style={estiloDestaque(accentColor)} className="contents">
      <Cabecalho nomeNegocio={nomeNegocio} accentColor={accentColor} progresso={progressoDo(4, progresso)} titulo="Seus dados" voltar={urlHorarios} compact paginaNegocio={paginaNegocio} />
      <FormularioReserva
        key={inicio}
        slug={slug}
        servicoId={servico.id}
        nomeServico={servico.name}
        nomeProfissional={nomeProfissional}
        profissional={profissional}
        dia={dia}
        inicio={inicio}
        candidatos={candidatos}
        fuso={fuso}
        urlHorarios={urlHorarios}
      />
    </div>
  );
}

function ResumoSelecoes({
  caminho, dia, servicoNome, duracao, profissionalNome,
}: {
  caminho: string; dia?: string; servicoNome?: string; duracao?: number; profissionalNome?: string;
}) {
  const chips = [
    servicoNome && `${servicoNome}${duracao ? ` · ${formatarDuracao(duracao)}` : ""}`,
    profissionalNome,
    dia && `${rotuloDia(dia).semana}, ${rotuloDia(dia).numero} ${rotuloDia(dia).mes}`,
  ].filter(Boolean);
  if (!chips.length) return null;
  return <ul aria-label="Resumo das escolhas" className="mt-2 mb-4 flex flex-wrap gap-2">{chips.map((chip, index) => <li key={`${chip}-${index}`}><Link href={caminho} className="rounded-full bg-selected px-3 py-1 text-xs font-medium text-text">{chip}</Link></li>)}</ul>;
}

function Vazio({ children }: { children: ReactNode }) {
  return <div className={`${CARTAO} text-center text-muted`}>{children}</div>;
}

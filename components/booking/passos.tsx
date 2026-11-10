import type { ReactNode } from "react";
import Link from "next/link";
import type { Slot } from "@/lib/availability";
import { AvisoFuso } from "./aviso-fuso";
import { formatarDuracao, formatarPreco, nomeDoFuso, rotuloDia } from "./datas";
import { FormularioReserva } from "./formulario-reserva";
import { ListaHorarios } from "./lista-horarios";
import { BOTAO_OPCAO, CARTAO } from "./estilos";
import { montarUrl, type ParamsReserva } from "./rotas";

export type Servico = { id: string; name: string; duration_minutes: number; price_cents: number };
export type Profissional = { id: string; name: string };

type Base = { slug: string; nomeNegocio: string; fuso: string };

function Cabecalho({ nomeNegocio, passo, titulo, voltar }: { nomeNegocio: string; passo: number; titulo: string; voltar?: string }) {
  return (
    <header className="space-y-2">
      <p className="text-sm text-zinc-500">{nomeNegocio}</p>
      {voltar && (
        <Link href={voltar} className="inline-block text-base text-zinc-600 underline dark:text-zinc-400">
          ← Voltar
        </Link>
      )}
      <p className="text-sm font-medium text-zinc-500">Passo {passo} de 4</p>
      <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
    </header>
  );
}

export function PassoServico({ slug, nomeNegocio, servicos }: Base & { servicos: Servico[] }) {
  return (
    <>
      <Cabecalho nomeNegocio={nomeNegocio} passo={1} titulo="Escolha o serviço" />
      {servicos.length === 0 ? (
        <Vazio>Este negócio ainda não tem serviços disponíveis.</Vazio>
      ) : (
        <ul className="space-y-3">
          {servicos.map((s) => (
            <li key={s.id}>
              <Link href={montarUrl(slug, { servico: s.id })} className={BOTAO_OPCAO}>
                <span className="space-y-0.5">
                  <span className="block text-lg font-semibold">{s.name}</span>
                  <span className="block text-sm text-zinc-500">{formatarDuracao(s.duration_minutes)}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{formatarPreco(s.price_cents)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function PassoProfissional({
  slug,
  nomeNegocio,
  servico,
  profissionais,
}: Base & { servico: Servico; profissionais: Profissional[] }) {
  const voltar = montarUrl(slug);
  const params: ParamsReserva = { servico: servico.id };
  return (
    <>
      <Cabecalho nomeNegocio={nomeNegocio} passo={2} titulo={`Quem faz ${servico.name.toLowerCase()}?`} voltar={voltar} />
      <ul className="space-y-3">
        <li>
          <Link href={montarUrl(slug, { ...params, profissional: "any" })} className={BOTAO_OPCAO}>
            <span className="text-lg font-semibold">Qualquer profissional</span>
            <span className="text-sm text-zinc-500">Mais horários</span>
          </Link>
        </li>
        {profissionais.map((p) => (
          <li key={p.id}>
            <Link href={montarUrl(slug, { ...params, profissional: p.id })} className={BOTAO_OPCAO}>
              <span className="text-lg font-semibold">{p.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function PassoDia({
  slug,
  nomeNegocio,
  fuso,
  params,
  dias,
  voltar,
}: Base & { params: ParamsReserva; dias: string[]; voltar: string }) {
  return (
    <>
      <Cabecalho nomeNegocio={nomeNegocio} passo={3} titulo="Escolha o dia" voltar={voltar} />
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {dias.map((dia) => {
          const r = rotuloDia(dia);
          return (
            <li key={dia}>
              <Link
                href={montarUrl(slug, { ...params, dia })}
                className="flex min-h-16 flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white text-center transition active:scale-[.97] hover:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <span className="text-xs uppercase text-zinc-500">{r.semana}</span>
                <span className="text-lg font-semibold tabular-nums">{r.numero}</span>
                <span className="text-xs text-zinc-500">{r.mes}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-zinc-500">Mostrando os próximos 14 dias ({nomeDoFuso(fuso)}).</p>
    </>
  );
}

export function PassoHorario({
  slug,
  nomeNegocio,
  fuso,
  params,
  dia,
  slots,
  aviso,
  voltar,
}: Base & {
  params: ParamsReserva;
  dia: string;
  slots: Slot[];
  aviso?: string;
  voltar: string;
}) {
  return (
    <>
      <Cabecalho nomeNegocio={nomeNegocio} passo={3} titulo="Escolha o horário" voltar={voltar} />
      {aviso && (
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-base text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {aviso}
        </p>
      )}
      <AvisoFuso fuso={fuso} nomeFuso={nomeDoFuso(fuso)} />
      {slots.length === 0 ? (
        <Vazio>
          Nenhum horário livre neste dia.{" "}
          <Link href={montarUrl(slug, { servico: params.servico, profissional: params.profissional })} className="underline">
            Escolher outro dia
          </Link>
        </Vazio>
      ) : (
        <ListaHorarios
          slots={slots}
          fuso={fuso}
          hrefPara={(slot) => montarUrl(slug, { ...params, dia, inicio: slot.start })}
        />
      )}
    </>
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
}: Base & {
  servico: Servico;
  profissional: string;
  nomeProfissional: string;
  dia: string;
  inicio: string;
  candidatos: string[];
  urlHorarios: string;
}) {
  return (
    <>
      <Cabecalho nomeNegocio={nomeNegocio} passo={4} titulo="Seus dados" voltar={urlHorarios} />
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
    </>
  );
}

function Vazio({ children }: { children: ReactNode }) {
  return <div className={`${CARTAO} text-center text-zinc-600 dark:text-zinc-400`}>{children}</div>;
}


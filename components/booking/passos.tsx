import type { ReactNode } from "react";
import Link from "next/link";
import { Alert, Avatar, colorsForOrderedKeys } from "@/components/ui";
import { ArrowRight, Users } from "lucide-react";
import type { Slot } from "@/lib/availability";
import { Ticket } from "@/components/marca";
import { AvisoFuso } from "./aviso-fuso";
import { formatarDuracao, nomeDoFuso, rotuloDia } from "./datas";
import { FormularioReserva } from "./formulario-reserva";
import { ListaHorarios } from "./lista-horarios";
import { montarUrl, type ParamsReserva } from "./rotas";
import { GaleriaServico, type FotoDaGaleria } from "./galeria-servico";
import { BilheteResumo, CabecalhoReserva, TituloReserva } from "./moldura";

export type Servico = { id: string; name: string; duration_minutes: number; price_cents?: number };
export type Profissional = { id: string; name: string; fotoUrl?: string | null };
export type DiaDisponivel = { dia: string; vagas: number; fechado: boolean };

type Base = {
  caminho: string;
  nomeNegocio: string;
  fuso: string;
  totalPassos?: number;
  paginaNegocio: string;
  foto?: string | null;
};

export function EtapaReserva({ nomeNegocio, paginaNegocio, foto, titulo, voltar, passo, total = 5, children }: {
  nomeNegocio: string;
  paginaNegocio: string;
  foto?: string | null;
  titulo: string;
  voltar: string;
  passo: number;
  total?: number;
  children: ReactNode;
}) {
  return (
    <>
      <CabecalhoReserva nome={nomeNegocio} foto={foto} paginaNegocio={paginaNegocio} voltar={voltar} progresso={{ atual: passo, total }} />
      <div className="pb-5 pt-6 motion-safe:animate-entrada sm:pb-7 sm:pt-10">
        <TituloReserva>{titulo}</TituloReserva>
      </div>
      {children}
    </>
  );
}

function ResumoEtapa({ servico, profissional, dia }: { servico: Servico; profissional?: string; dia?: string }) {
  const rotulo = dia ? rotuloDia(dia) : null;
  return (
    <div className="sticky top-0 z-10 pb-2 pt-1">
      <BilheteResumo
        servico={servico.name}
        preco={servico.price_cents}
        profissional={profissional}
        quando={rotulo ? `${rotulo.semana}, ${rotulo.numero} ${rotulo.mes}` : undefined}
        detalhe={formatarDuracao(servico.duration_minutes)}
      />
    </div>
  );
}

export function PassoProfissional({ caminho, servico, profissionais, voltar, galeria, totalPassos = 5, ...base }: Base & {
  servico: Servico;
  profissionais: Profissional[];
  voltar?: string;
  galeria?: FotoDaGaleria[];
}) {
  const cores = colorsForOrderedKeys(profissionais.map((p) => p.id));
  const escolha = (id: string) => montarUrl(caminho, { servico: totalPassos === 5 ? servico.id : undefined, profissional: id });
  return (
    <EtapaReserva {...base} total={totalPassos} passo={totalPassos - 3} titulo={`Quem faz ${servico.name.toLowerCase()}?`} voltar={voltar ?? caminho}>
      <ResumoEtapa servico={servico} />
      <div className="mt-3 grid gap-5 motion-safe:animate-entrada">
        {galeria && galeria.length > 0 && <GaleriaServico fotos={galeria} nomeServico={servico.name} />}
        {profissionais.length === 0 ? (
          <p>Nenhum profissional disponível para este serviço.</p>
        ) : (
          <ul className="grid gap-2.5">
            <li>
              <Ticket as={Link} href={escolha("any")} prefetch={false} tom="claro" className="bilhete-toque min-h-16" canhoto={<ArrowRight aria-hidden="true" size={22} />}>
                <span className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ticket" aria-hidden="true"><Users size={19} /></span>
                  <span><span className="block font-bold">Qualquer profissional</span><span className="block text-sm">Mais horários disponíveis</span></span>
                </span>
              </Ticket>
            </li>
            {profissionais.map((p) => (
              <li key={p.id}>
                <Ticket as={Link} href={escolha(p.id)} prefetch={false} tom="claro" className="bilhete-toque min-h-16" canhoto={<ArrowRight aria-hidden="true" size={22} />}>
                  <span className="flex items-center gap-3 font-bold"><Avatar name={p.name} colorKey={cores.get(p.id) ?? p.id} size="compact" src={p.fotoUrl} decorative />{p.name}</span>
                </Ticket>
              </li>
            ))}
          </ul>
        )}
      </div>
    </EtapaReserva>
  );
}

export function PassoDia({ caminho, params, dias, voltar, servico, nomeProfissional, totalPassos = 5, ...base }: Base & {
  params: ParamsReserva;
  dias: DiaDisponivel[];
  voltar: string;
  servico: Servico;
  nomeProfissional: string;
}) {
  return (
    <EtapaReserva {...base} total={totalPassos} passo={totalPassos - 2} titulo="Escolha o dia" voltar={voltar}>
      <ResumoEtapa servico={servico} profissional={nomeProfissional} />
      <ul aria-label="Dias da agenda" className="mt-3 grid grid-cols-5 gap-1.5 motion-safe:animate-entrada sm:grid-cols-7 sm:gap-2">
        {dias.map(({ dia, vagas, fechado }, i) => {
          const r = rotuloDia(dia);
          const semana = i === 0 ? "Hoje" : i === 1 ? "Amanhã" : r.semana;
          const estado = fechado ? "Fechado" : vagas === 0 ? "Sem vaga" : vagas === 1 ? "1 vaga" : `${vagas} vagas`;
          const diaConteudo = (
            <>
              <span className="text-xs font-semibold capitalize">{semana}</span>
              <span className="font-display text-2xl font-black leading-none tabular-nums">{r.numero}</span>
              <span className="text-xs">{r.mes}</span>
              <span className="text-xs font-semibold">{estado}</span>
            </>
          );
          const classe = "flex min-h-24 flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-2 text-center";
          return (
            <li key={dia}>
              {vagas > 0 ? (
                <Link href={montarUrl(caminho, { ...params, dia })} prefetch={false} className={`${classe} bg-ticket-claro text-ticket-tinta hover:bg-ticket focus-visible:outline-offset-[-4px] focus-visible:outline-ticket-tinta`}>{diaConteudo}</Link>
              ) : (
                <span className={`${classe} bg-[var(--negocio-profundo)] ${fechado ? "border border-dashed border-white/60" : "border border-white/30"}`}>{diaConteudo}</span>
              )}
            </li>
          );
        })}
      </ul>
      {dias.every((dia) => dia.vagas === 0) && <p className="mt-4">Nenhum horário livre nos próximos 14 dias.</p>}
    </EtapaReserva>
  );
}

export function PassoHorario({ caminho, fuso, params, dia, slots, aviso, voltar, servico, nomeProfissional, totalPassos = 5, ...base }: Base & {
  params: ParamsReserva;
  dia: string;
  slots: Slot[];
  aviso?: string;
  voltar: string;
  servico: Servico;
  nomeProfissional: string;
}) {
  return (
    <EtapaReserva {...base} total={totalPassos} passo={totalPassos - 1} titulo="Escolha o horário" voltar={voltar}>
      <ResumoEtapa servico={servico} profissional={nomeProfissional} dia={dia} />
      <div className="mt-3 space-y-4 motion-safe:animate-entrada">
        {aviso && <Alert tone="warning" tamanho="lg">{aviso}</Alert>}
        <AvisoFuso fuso={fuso} nomeFuso={nomeDoFuso(fuso)} sobreNegocio />
        {slots.length === 0 ? (
          <div className="rounded-lg bg-[var(--negocio-profundo)] p-4">
            <p>Nenhum horário livre neste dia.</p>
            <Link href={voltar} className="inline-flex min-h-11 items-center font-semibold underline">Escolher outro dia</Link>
          </div>
        ) : (
          <ListaHorarios slots={slots} fuso={fuso} hrefPara={(slot) => montarUrl(caminho, { ...params, dia, inicio: slot.start })} />
        )}
      </div>
    </EtapaReserva>
  );
}

export function PassoDados({ slug, fuso, servico, profissional, nomeProfissional, dia, inicio, candidatos, urlHorarios, urlDias, ...base }: Base & {
  slug: string;
  servico: Servico;
  profissional: string;
  nomeProfissional: string;
  dia: string;
  inicio: string;
  candidatos: string[];
  urlHorarios: string;
  urlDias: string;
}) {
  return (
    <EtapaReserva {...base} passo={5} titulo="Seus dados" voltar={urlHorarios}>
      <FormularioReserva
        key={inicio}
        slug={slug}
        servicoId={servico.id}
        nomeServico={servico.name}
        preco={servico.price_cents}
        nomeProfissional={nomeProfissional}
        profissional={profissional}
        dia={dia}
        inicio={inicio}
        candidatos={candidatos}
        fuso={fuso}
        urlHorarios={urlHorarios}
        urlDias={urlDias}
      />
    </EtapaReserva>
  );
}

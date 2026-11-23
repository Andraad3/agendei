import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PassoDia, PassoHorario, PassoProfissional } from "@/components/booking/passos";
import { montarUrl, type ParamsReserva } from "@/components/booking/rotas";
import { formatarDataLonga, formatarHora, proximosDias } from "@/components/booking/datas";
import { CARTAO, estiloDestaque } from "@/components/booking/estilos";
import { Button, Skeleton } from "@/components/ui";
import { getAvailability } from "@/lib/db/availability";
import { dia as lerDia, instante } from "@/lib/validation/booking";
import { carregarReserva, caminhoReserva, type ReservaGerenciavel } from "../../_lib/reserva";
import { ERROS, TelaErro, Linha } from "../../_lib/ui";
import { remarcarReserva } from "../actions";

export default function PaginaRemarcar(props: PageProps<"/reserva/[token]/remarcar">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-8">
      <Suspense fallback={<div className={`${CARTAO} h-64`} aria-busy="true"><Skeleton className="size-full" /></div>}>
        <Remarcar {...props} />
      </Suspense>
    </main>
  );
}

/**
 * Remarcação em quatro passos, pela querystring (como a reserva pública):
 * profissional → dia → horário → confirmação. O horário da própria reserva não bloqueia
 * a lista (ver `ignorarReserva` em getAvailability).
 */
async function Remarcar({ params, searchParams }: PageProps<"/reserva/[token]/remarcar">) {
  await connection();
  const { token } = await params;
  const sp = await searchParams;
  const valor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const carregada = await carregarReserva(token);
  if (!carregada.ok) return <TelaErro motivo={carregada.motivo} />;
  const { reserva, situacao } = carregada;
  if (!situacao.podeAlterar) redirect(caminhoReserva(token));

  const caminho = `${caminhoReserva(token)}/remarcar`;
  const base = { caminho, nomeNegocio: reserva.negocioNome, fuso: reserva.fuso, accentColor: reserva.accentColor, paginaNegocio: `/${reserva.negocioSlug}` };
  const erro = valor(sp.erro);
  const aviso = erro && ERROS[erro] ? ERROS[erro] : undefined;

  // Passo 1: profissional (o atual ou qualquer um).
  const profissional = valor(sp.profissional);
  if (profissional !== "any" && profissional !== reserva.staffId) {
    return (
      <PassoProfissional
        {...base}
        progresso={{ atual: 1, total: 4 }}
        servico={{
          id: reserva.servicoId,
          name: reserva.servicoNome,
          duration_minutes: reserva.servicoDuracaoMinutos,
          price_cents: 0,
        }}
        profissionais={[{ id: reserva.staffId, name: reserva.staffNome }]}
        voltar={caminhoReserva(token)}
      />
    );
  }

  // Passo 2: dia.
  const dia = lerDia(valor(sp.dia));
  const paramsProfissional: ParamsReserva = { profissional };
  if (!dia) {
    return (
      <PassoDia
        {...base}
        progresso={{ atual: 2, total: 4 }}
        params={paramsProfissional}
        dias={proximosDias(new Date(), reserva.fuso)}
        voltar={montarUrl(caminho)}
      />
    );
  }

  // Passo 3: horário livre no dia (com a lista de candidatos de cada horário).
  const slots = await getAvailability({
    businessId: reserva.businessId,
    serviceId: reserva.servicoId,
    staffId: profissional,
    date: dia,
    ignorarReserva: { staffId: reserva.staffId, inicio: reserva.inicio.toISOString() },
  });

  const inicio = instante(valor(sp.inicio));
  if (!inicio) {
    return (
      <PassoHorario
        {...base}
        progresso={{ atual: 3, total: 4 }}
        params={paramsProfissional}
        dia={dia}
        slots={slots}
        aviso={aviso}
        voltar={montarUrl(caminho, paramsProfissional)}
      />
    );
  }

  const escolhido = slots.find((s) => new Date(s.start).getTime() === new Date(inicio).getTime());
  if (!escolhido) {
    redirect(montarUrl(caminho, { ...paramsProfissional, dia, erro: "indisponivel" }));
  }

  // Passo 4: confirmação com o antes e o depois.
  const nomeNovo = profissional === "any" ? "Qualquer profissional" : reserva.staffNome;
  return <Confirmacao token={token} reserva={reserva} dia={dia} profissional={profissional} inicio={escolhido.start} candidatos={escolhido.staffIds} nomeNovo={nomeNovo} caminho={caminho} />;
}

async function Confirmacao({
  token,
  reserva,
  dia,
  profissional,
  inicio,
  candidatos,
  nomeNovo,
  caminho,
}: {
  token: string;
  reserva: ReservaGerenciavel;
  dia: string;
  profissional: string;
  inicio: string;
  candidatos: string[];
  nomeNovo: string;
  caminho: string;
}) {
  const fuso = reserva.fuso;
  const quando = (instanteIso: string | Date) =>
    `${formatarDataLonga(instanteIso, fuso)} às ${formatarHora(instanteIso, fuso)}`;
  return (
    <section style={estiloDestaque(reserva.accentColor)} className={`${CARTAO} space-y-5`}>
      <div className="space-y-1">
        <p className="text-sm font-medium text-subtle">Passo 4 de 4</p>
        <h1 className="text-2xl font-semibold tracking-tight">Confirmar nova data</h1>
      </div>
      <dl className="space-y-3 text-base">
        <Linha titulo="Serviço" valor={reserva.servicoNome} />
        <Linha titulo="Profissional" valor={nomeNovo} />
        <Linha titulo="Horário atual" valor={quando(reserva.inicio)} />
        <Linha titulo="Novo horário" valor={quando(inicio)} />
      </dl>
      <form action={remarcarReserva.bind(null, token)} className="space-y-3">
        <input type="hidden" name="dia" value={dia} />
        <input type="hidden" name="inicio" value={inicio} />
        <input type="hidden" name="profissional" value={profissional} />
        <input type="hidden" name="candidatos" value={candidatos.join(",")} />
        <Button type="submit" variant="ticket" className="w-full">
          Confirmar nova data
        </Button>
      </form>
      <Link href={montarUrl(caminho, { profissional, dia })} className="block text-center text-base text-muted underline">
        Escolher outro horário
      </Link>
    </section>
  );
}

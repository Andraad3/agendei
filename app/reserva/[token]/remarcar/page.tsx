import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { EtapaReserva, PassoDia, PassoHorario, PassoProfissional } from "@/components/booking/passos";
import { montarUrl } from "@/components/booking/rotas";
import { formatarDataLonga, formatarHora, proximosDias } from "@/components/booking/datas";
import { BilheteResumo, CarregandoReserva, MolduraReserva } from "@/components/booking/moldura";
import { getAvailability, getAvailabilityByDay } from "@/lib/db/availability";
import { dia as lerDia, instante } from "@/lib/validation/booking";
import { carregarReserva, caminhoReserva } from "../../_lib/reserva";
import { ERROS, TelaErro } from "../../_lib/ui";
import { remarcarReserva } from "../actions";
import { ConfirmarRemarcacao } from "./confirmar-remarcacao";

export default function PaginaRemarcar(props: PageProps<"/reserva/[token]/remarcar">) {
  return <Suspense fallback={<CarregandoReserva />}><Remarcar {...props} /></Suspense>;
}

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
  const base = {
    caminho,
    nomeNegocio: reserva.negocioNome,
    fuso: reserva.fuso,
    foto: reserva.foto,
    paginaNegocio: `/${reserva.negocioSlug}`,
    totalPassos: 4,
  };
  const servico = {
    id: reserva.servicoId,
    name: reserva.servicoNome,
    duration_minutes: reserva.servicoDuracaoMinutos,
    price_cents: reserva.preco,
  };
  const moldura = { cor: reserva.accentColor, banner: reserva.banner, tint: reserva.tint };

  const profissional = valor(sp.profissional);
  if (profissional !== "any" && profissional !== reserva.staffId) {
    return (
      <MolduraReserva {...moldura}>
        <PassoProfissional
          {...base}
          servico={servico}
          profissionais={[{ id: reserva.staffId, name: reserva.staffNome, fotoUrl: reserva.fotoProfissional }]}
          voltar={caminhoReserva(token)}
        />
      </MolduraReserva>
    );
  }

  const dia = lerDia(valor(sp.dia));
  const paramsProfissional = { profissional };
  const disponibilidade = {
    businessId: reserva.businessId,
    serviceId: reserva.servicoId,
    staffId: profissional,
    ignorarReserva: { staffId: reserva.staffId, inicio: reserva.inicio.toISOString() },
  };
  const nomeProfissional = profissional === "any" ? "Qualquer profissional" : reserva.staffNome;
  if (!dia) {
    const dias = await getAvailabilityByDay(disponibilidade, proximosDias(new Date(), reserva.fuso));
    return (
      <MolduraReserva {...moldura}>
        <PassoDia
          {...base}
          servico={servico}
          nomeProfissional={nomeProfissional}
          params={paramsProfissional}
          dias={dias.map(({ slots, ...d }) => ({ ...d, vagas: slots.length }))}
          voltar={caminho}
        />
      </MolduraReserva>
    );
  }

  const slots = await getAvailability({ ...disponibilidade, date: dia });
  const inicio = instante(valor(sp.inicio));
  if (!inicio) {
    const erro = valor(sp.erro);
    return (
      <MolduraReserva {...moldura}>
        <PassoHorario
          {...base}
          servico={servico}
          nomeProfissional={nomeProfissional}
          params={paramsProfissional}
          dia={dia}
          slots={slots}
          aviso={erro && Object.hasOwn(ERROS, erro) ? ERROS[erro] : undefined}
          voltar={montarUrl(caminho, paramsProfissional)}
        />
      </MolduraReserva>
    );
  }

  const escolhido = slots.find((s) => new Date(s.start).getTime() === new Date(inicio).getTime());
  if (!escolhido) redirect(montarUrl(caminho, { ...paramsProfissional, dia, erro: "indisponivel" }));

  const quando = (data: string | Date) => `${formatarDataLonga(data, reserva.fuso)} às ${formatarHora(data, reserva.fuso)}`;
  const voltar = montarUrl(caminho, { profissional, dia });
  return (
    <MolduraReserva {...moldura}>
      <EtapaReserva {...base} titulo="Confirmar nova data" passo={4} total={4} voltar={voltar}>
        <p className="mb-2 text-sm font-semibold">Novo horário</p>
        <BilheteResumo servico={reserva.servicoNome} preco={reserva.preco} profissional={nomeProfissional} quando={quando(escolhido.start)} />
        <p className="mt-4 rounded-lg bg-[var(--negocio-profundo)] p-3 text-sm"><strong>Horário atual</strong><br />{quando(reserva.inicio)} · {reserva.staffNome}</p>
        <form action={remarcarReserva.bind(null, token)} className="flex flex-1 flex-col pt-5">
          <input type="hidden" name="dia" value={dia} />
          <input type="hidden" name="inicio" value={escolhido.start} />
          <input type="hidden" name="profissional" value={profissional} />
          <input type="hidden" name="candidatos" value={escolhido.staffIds.join(",")} />
          <ConfirmarRemarcacao voltar={voltar} />
        </form>
      </EtapaReserva>
    </MolduraReserva>
  );
}

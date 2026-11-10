import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import {
  PassoDados,
  PassoDia,
  PassoHorario,
  PassoProfissional,
  PassoServico,
} from "@/components/booking/passos";
import { caminhoPublico, montarUrl, type ParamsReserva } from "@/components/booking/rotas";
import { proximosDias } from "@/components/booking/datas";
import { CARTAO } from "@/components/booking/estilos";
import { getAvailability } from "@/lib/db/availability";
import { createPublicClient } from "@/lib/supabase/public";
import { dia as lerDia, instante } from "@/lib/validation/booking";

// Rota bloqueante: a busca do negócio roda antes do envio, então `notFound()` sai com 404
// de verdade (dentro de um <Suspense> sairia 200 com a página de não encontrado).
export const instant = false;

export default async function PaginaReserva({ params, searchParams }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const sb = createPublicClient();
  const { data: negocio } = await sb
    .from("businesses")
    .select("id, name, timezone")
    .eq("slug", slug)
    .maybeSingle();
  if (!negocio) notFound();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-8">
      <Suspense fallback={<EsqueletoReserva />}>
        <Fluxo slug={slug} negocio={negocio} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Negocio = { id: string; name: string; timezone: string };

/**
 * Decide a etapa pela querystring: servico → profissional → dia → inicio (dados).
 * Cada etapa só renderiza com os passos anteriores válidos.
 */
async function Fluxo({
  slug,
  negocio,
  searchParams,
}: {
  slug: string;
  negocio: Negocio;
  searchParams: PageProps<"/[slug]">["searchParams"];
}) {
  const sp = await searchParams;
  const valor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const sb = createPublicClient();

  const base = { caminho: caminhoPublico(slug), nomeNegocio: negocio.name, fuso: negocio.timezone };

  const { data: servicos } = await sb
    .from("services")
    .select("id, name, duration_minutes, price_cents")
    .eq("business_id", negocio.id)
    .eq("active", true)
    .order("name");
  const listaServicos = servicos ?? [];

  const params0: ParamsReserva = {
    servico: valor(sp.servico),
    profissional: valor(sp.profissional),
    dia: valor(sp.dia),
    inicio: valor(sp.inicio),
  };

  const servico = listaServicos.find((s) => s.id === params0.servico);
  if (!servico) {
    return <PassoServico {...base} servicos={listaServicos} />;
  }

  const [{ data: equipe }, { data: vinculos }] = await Promise.all([
    sb.from("staff").select("id, name").eq("business_id", negocio.id).eq("active", true).order("name"),
    sb.from("staff_services").select("staff_id").eq("service_id", servico.id),
  ]);
  const fazemServico = new Set((vinculos ?? []).map((v) => v.staff_id));
  const profissionais = (equipe ?? []).filter((p) => fazemServico.has(p.id));

  const profissional =
    params0.profissional === "any" || profissionais.some((p) => p.id === params0.profissional)
      ? params0.profissional
      : undefined;
  if (!profissional) {
    return <PassoProfissional {...base} servico={servico} profissionais={profissionais} />;
  }

  const paramsProfissional: ParamsReserva = { servico: servico.id, profissional };
  const dia = lerDia(params0.dia);
  if (!dia) {
    return (
      <PassoDia
        {...base}
        params={paramsProfissional}
        dias={proximosDias(new Date(), negocio.timezone)}
        voltar={montarUrl(base.caminho, { servico: servico.id })}
      />
    );
  }

  const urlHorarios = montarUrl(base.caminho, { ...paramsProfissional, dia });
  const inicio = instante(params0.inicio);
  const slots = await getAvailability({
    businessId: negocio.id,
    serviceId: servico.id,
    staffId: profissional,
    date: dia,
  });

  if (!inicio) {
    const avisoIndisponivel =
      valor(sp.erro) === "indisponivel" ? "Esse horário não está mais disponível. Escolha outro." : undefined;
    return (
      <PassoHorario
        {...base}
        params={paramsProfissional}
        dia={dia}
        slots={slots}
        aviso={avisoIndisponivel}
        voltar={montarUrl(base.caminho, { servico: servico.id, profissional })}
      />
    );
  }

  // O horário da URL precisa ainda estar na lista do dia; senão volta ao seletor.
  const escolhido = slots.find((s) => new Date(s.start).getTime() === new Date(inicio).getTime());
  if (!escolhido) redirect(`${urlHorarios}&erro=indisponivel`);

  const nomeProfissional =
    profissional === "any" ? "Qualquer profissional" : profissionais.find((p) => p.id === profissional)?.name ?? "";

  return (
    <PassoDados
      {...base}
      slug={slug}
      servico={servico}
      profissional={profissional}
      nomeProfissional={nomeProfissional}
      dia={dia}
      inicio={escolhido.start}
      candidatos={escolhido.staffIds}
      urlHorarios={urlHorarios}
    />
  );
}

function EsqueletoReserva() {
  return (
    <div className={`${CARTAO} h-64 animate-pulse`} aria-busy="true" aria-label="Carregando horários">
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

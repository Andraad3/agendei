import { Suspense } from "react";
import { connection } from "next/server";
import { Card, PageHeader } from "@/components/ui";
import { AjudaDasMetricas } from "@/components/desempenho/ajuda";
import { Cartoes } from "@/components/desempenho/cartoes";
import { EstadoVazio } from "@/components/desempenho/estado-vazio";
import { EsqueletoDoDesempenho } from "@/components/desempenho/esqueleto";
import { Funil } from "@/components/desempenho/funil";
import { GraficoDiario } from "@/components/desempenho/grafico-diario";
import { Links } from "@/components/desempenho/links";
import { SeletorPeriodo } from "@/components/desempenho/seletor-periodo";
import { TabelaProfissionais, TabelaServicos } from "@/components/desempenho/tabelas";
import { utcToZonedParts } from "@/lib/agenda";
import { lerPeriodo } from "@/lib/analytics/periodo";
import { buscarDesempenho, type Desempenho } from "@/lib/painel/desempenho";
import { requireNegocio } from "../_lib/guards";

export default function DesempenhoPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  return (
    <Suspense fallback={<EsqueletoDoDesempenho />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const { userId, business } = await requireNegocio();
  const params = await searchParams;

  // "Hoje" depende do relógio: só depois de entrar em request time.
  await connection();
  const periodo = lerPeriodo(params.periodo);
  const hoje = utcToZonedParts(new Date(), business.timezone).date;
  const dados = await buscarDesempenho(userId, { id: business.id, timezone: business.timezone }, hoje, periodo);

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        title="Desempenho"
        description="Visitas, reservas e receita da sua página pública."
        actions={<SeletorPeriodo periodo={periodo} />}
      />

      {dados.temDados ? <PainelDoPeriodo dados={dados} /> : <EstadoVazio caminho={`/${business.slug}`} />}

      <AjudaDasMetricas dias={periodo} />
    </section>
  );
}

function PainelDoPeriodo({ dados }: { dados: Desempenho }) {
  const dias = dados.periodo;
  const rotuloPeriodo = `nos últimos ${dias} dias`;
  return (
    <>
      <Cartoes atual={dados.atual} anterior={dados.anterior} previsto={dados.previsto} dias={dias} />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="min-w-0 lg:col-span-3">
          <h2 className="mb-4 text-base font-semibold">Visitas e reservas por dia</h2>
          <GraficoDiario key={dias} dias={dados.diario} rotuloPeriodo={rotuloPeriodo} />
        </Card>
        <Card className="flex min-w-0 flex-col lg:col-span-2">
          <h2 className="mb-4 text-base font-semibold">Funil da reserva</h2>
          <Funil
            contagens={{
              visitantes: dados.atual.visitantes,
              escolheramServico: dados.atual.escolheramServico,
              escolheramHorario: dados.atual.escolheramHorario,
              reservaram: dados.atual.reservas,
            }}
          />
        </Card>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2 min-[1380px]:grid-cols-5">
        <Card className="min-w-0 min-[1380px]:col-span-2">
          <h2 className="mb-1 text-base font-semibold">Serviços</h2>
          <p className="mb-4 text-xs text-muted">Ordenados pela receita realizada.</p>
          <TabelaServicos servicos={dados.servicos} />
        </Card>
        <Card className="min-w-0 min-[1380px]:col-span-2">
          <h2 className="mb-1 text-base font-semibold">Profissionais</h2>
          <p className="mb-4 text-xs text-muted">Reservas com atendimento no período, sem as canceladas.</p>
          <TabelaProfissionais profissionais={dados.profissionais} />
        </Card>
        <Card className="min-w-0 lg:col-span-2 min-[1380px]:col-span-1">
          <h2 className="mb-1 text-base font-semibold">Links da página</h2>
          <Links links={dados.links} />
        </Card>
      </div>
    </>
  );
}

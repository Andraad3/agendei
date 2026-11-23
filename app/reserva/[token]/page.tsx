import { Suspense } from "react";
import { connection } from "next/server";
import { Alert, ButtonLink, Skeleton } from "@/components/ui";
import { estiloDestaque } from "@/components/booking/estilos";
import { carregarReserva } from "../_lib/reserva";
import { AVISOS, ERROS, ResumoReserva, TelaErro, motivoFechado } from "../_lib/ui";
import { cancelarReserva } from "./actions";
import { CancelarReserva } from "./cancelar-reserva";

export default function PaginaGerenciarReserva(props: PageProps<"/reserva/[token]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-8">
      <Suspense fallback={<EsqueletoCartao />}>
        <Gerenciar {...props} />
      </Suspense>
    </main>
  );
}

async function Gerenciar({ params, searchParams }: PageProps<"/reserva/[token]">) {
  await connection();
  const { token } = await params;
  const sp = await searchParams;
  const valor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const carregada = await carregarReserva(token);
  if (!carregada.ok) return <TelaErro motivo={carregada.motivo} />;
  const { reserva, situacao } = carregada;

  const aviso = valor(sp.aviso);
  const erro = valor(sp.erro);

  return (
    <div style={estiloDestaque(reserva.accentColor)} className="flex flex-col gap-6">
      {aviso && AVISOS[aviso] && <Alert tone="success" tamanho="lg">{AVISOS[aviso]}</Alert>}
      {erro && ERROS[erro] && <Alert tone="warning" tamanho="lg">{ERROS[erro]}</Alert>}

      <ResumoReserva reserva={reserva} titulo={`Olá, ${reserva.primeiroNome}!`} />

      {situacao.podeAlterar ? (
        <section className="space-y-3">
          <ButtonLink href={`/reserva/${token}/remarcar`} variant="ticket" className="w-full">
            Remarcar
          </ButtonLink>
          <CancelarReserva acao={cancelarReserva.bind(null, token)} />
        </section>
      ) : (
        <p role="status" className="rounded-xl bg-surface p-3 text-base text-text">
          {motivoFechado(situacao.motivo)}
        </p>
      )}
    </div>
  );
}

function EsqueletoCartao() {
  return (
    <div className="h-64 rounded-3xl border border-border bg-surface" aria-busy="true">
      <Skeleton className="size-full rounded-3xl" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

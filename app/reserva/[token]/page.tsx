import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { BOTAO_PRIMARIO } from "@/components/booking/estilos";
import { carregarReserva } from "../_lib/reserva";
import { AVISOS, ERROS, Aviso, ResumoReserva, TelaErro, motivoFechado } from "../_lib/ui";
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
    <>
      {aviso && AVISOS[aviso] && <Aviso tipo="ok" texto={AVISOS[aviso]} />}
      {erro && ERROS[erro] && <Aviso tipo="erro" texto={ERROS[erro]} />}

      <ResumoReserva reserva={reserva} titulo={`Olá, ${reserva.primeiroNome}!`} />

      {situacao.podeAlterar ? (
        <section className="space-y-3">
          <Link href={`/reserva/${token}/remarcar`} className={BOTAO_PRIMARIO}>
            Remarcar
          </Link>
          <CancelarReserva acao={cancelarReserva.bind(null, token)} />
        </section>
      ) : (
        <p role="status" className="rounded-xl bg-zinc-100 p-3 text-base text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          {motivoFechado(situacao.motivo)}
        </p>
      )}
    </>
  );
}

function EsqueletoCartao() {
  return (
    <div className="h-64 animate-pulse rounded-3xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" aria-busy="true">
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

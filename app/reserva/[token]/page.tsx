import { Suspense } from "react";
import { connection } from "next/server";
import { Alert, ButtonLink } from "@/components/ui";
import { CabecalhoReserva, CarregandoReserva, MolduraReserva, TituloReserva } from "@/components/booking/moldura";
import { carregarReserva } from "../_lib/reserva";
import { AVISOS, ERROS, ResumoReserva, TelaErro, motivoFechado } from "../_lib/ui";
import { cancelarReserva } from "./actions";
import { CancelarReserva } from "./cancelar-reserva";

export default function PaginaGerenciarReserva(props: PageProps<"/reserva/[token]">) {
  return (
    <Suspense fallback={<CarregandoReserva />}>
      <Gerenciar {...props} />
    </Suspense>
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
  const paginaNegocio = `/${reserva.negocioSlug}`;
  return (
    <MolduraReserva cor={reserva.accentColor} banner={reserva.banner} tint={reserva.tint}>
      <CabecalhoReserva nome={reserva.negocioNome} foto={reserva.foto} paginaNegocio={paginaNegocio} voltar={paginaNegocio} />
      <section className="mt-8 space-y-5 motion-safe:animate-entrada sm:mt-12">
        <TituloReserva>Olá, {reserva.primeiroNome}!</TituloReserva>
        {aviso && Object.hasOwn(AVISOS, aviso) && <Alert tone="success" tamanho="lg">{AVISOS[aviso]}</Alert>}
        {erro && Object.hasOwn(ERROS, erro) && <Alert tone="warning" tamanho="lg">{ERROS[erro]}</Alert>}
        <ResumoReserva reserva={reserva} />
        {situacao.podeAlterar ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <ButtonLink href={`/reserva/${token}/remarcar`} variant="ticket">Remarcar</ButtonLink>
            <CancelarReserva acao={cancelarReserva.bind(null, token)} />
          </div>
        ) : (
          <p role="status">{motivoFechado(situacao.motivo)}</p>
        )}
        <ButtonLink href={paginaNegocio} variant="cartaz">Voltar à página</ButtonLink>
      </section>
    </MolduraReserva>
  );
}

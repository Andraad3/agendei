import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CalendarPlus, Check, MessageCircle } from "lucide-react";
import { ButtonLink, botaoClasse } from "@/components/ui";
import { BilheteResumo, CabecalhoReserva, CarregandoReserva, MolduraReserva, TituloReserva } from "@/components/booking/moldura";
import { formatarDataLonga, formatarHora, formatarDuracao } from "@/components/booking/datas";
import { lerConfirmacao, NOME_COOKIE_CONFIRMACAO } from "@/components/booking/confirmacao";
import { buscarNegocioPorSlug } from "../_lib/consultas";
import { detalhesDaConfirmacao } from "../_lib/confirmacao";
import { RastreadorDeVisitas } from "@/components/analytics/rastreador";
import { urlDaFoto } from "@/lib/fotos/url";

export default function PaginaConfirmada(props: PageProps<"/[slug]/confirmado">) {
  return (
    <Suspense fallback={<CarregandoReserva />}>
      <Confirmacao {...props} />
    </Suspense>
  );
}

async function Confirmacao({ params }: PageProps<"/[slug]/confirmado">) {
  await connection();
  const { slug } = await params;
  const [jar, negocio] = await Promise.all([cookies(), buscarNegocioPorSlug(slug)]);
  if (!negocio) notFound();

  const resumo = lerConfirmacao(jar.get(NOME_COOKIE_CONFIRMACAO)?.value, slug);
  const paginaNegocio = `/${slug}`;
  const moldura = { cor: negocio.accent_color, banner: urlDaFoto(negocio.banner_key), tint: negocio.banner_tint };
  const cabecalho = { nome: negocio.name, foto: urlDaFoto(negocio.photo_key), paginaNegocio, voltar: paginaNegocio };

  if (!resumo) {
    return (
      <MolduraReserva {...moldura}>
        <CabecalhoReserva {...cabecalho} />
        <section className="mt-8 space-y-4">
          <TituloReserva>Não encontramos os dados desta reserva</TituloReserva>
          <p>Se você acabou de reservar, confira seu e-mail.</p>
          <ButtonLink href={paginaNegocio} variant="ticket">Fazer outra reserva</ButtonLink>
        </section>
      </MolduraReserva>
    );
  }

  const { servico, profissional, inicio, fim } = await detalhesDaConfirmacao(negocio, resumo);
  const temAgenda = fim !== null;

  return (
    <MolduraReserva {...moldura}>
      <Suspense fallback={null}><RastreadorDeVisitas slug={slug} /></Suspense>
      <CabecalhoReserva {...cabecalho} />
      <section className="mt-8 space-y-5 motion-safe:animate-entrada sm:mt-12">
        <p className="flex items-center gap-2 font-bold text-ticket"><Check size={20} aria-hidden="true" /> Reserva confirmada</p>
        <TituloReserva>Até lá, {resumo.primeiroNome}!</TituloReserva>
        <BilheteResumo
          servico={servico?.name ?? "Seu atendimento"}
          profissional={profissional ?? undefined}
          detalhe={servico ? formatarDuracao(servico.duration_minutes) : undefined}
          preco={resumo.preco ?? servico?.price_cents}
          quando={`${formatarDataLonga(inicio, negocio.timezone)} às ${formatarHora(inicio, negocio.timezone)}`}
        />
        <p className="text-sm">
          <strong>Código: {resumo.bookingId.slice(0, 8).toUpperCase()}</strong><br />
          Enviamos a confirmação para o seu e-mail, com o link para cancelar ou remarcar.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {temAgenda && (
            <a href={`${paginaNegocio}/confirmado/agenda`} download className={botaoClasse({ variant: "ticket" })}>
              <CalendarPlus size={20} aria-hidden="true" /> Adicionar à agenda
            </a>
          )}
          {negocio.whatsapp && (
            <a href={`https://wa.me/${negocio.whatsapp}`} target="_blank" rel="noopener" data-evento="whatsapp_click" className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/60 px-3 text-sm font-bold hover:text-ticket">
              <MessageCircle size={20} aria-hidden="true" /> WhatsApp
            </a>
          )}
        </div>
        <ButtonLink href={paginaNegocio} variant="ticket" className="bg-ticket-claro">Voltar à página</ButtonLink>
      </section>
    </MolduraReserva>
  );
}

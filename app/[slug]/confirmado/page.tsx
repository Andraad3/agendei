import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CheckCircle2 } from "lucide-react";
import { ButtonLink, Card, Lozenge } from "@/components/ui";
import { CARTAO, estiloDestaque } from "@/components/booking/estilos";
import { formatarDataLonga, formatarHora, formatarDuracao } from "@/components/booking/datas";
import { lerConfirmacao, NOME_COOKIE_CONFIRMACAO } from "@/components/booking/confirmacao";
import { buscarNegocioPorSlug, buscarNomeProfissional, buscarServico } from "../_lib/consultas";
import { RastreadorDeVisitas } from "@/components/analytics/rastreador";

export default function PaginaConfirmada(props: PageProps<"/[slug]/confirmado">) {
  return (
    <main className="hero-mesh mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-8" style={estiloDestaque("green")}>
      <Suspense fallback={null}>
        <RastreadorDoSlug params={props.params} />
      </Suspense>
      <Suspense fallback={<Card className="h-64 animate-pulse"><span className="sr-only">Carregando confirmação</span></Card>}>
        <Confirmacao {...props} />
      </Suspense>
    </main>
  );
}

/** Rastreador da confirmação: o slug vem de `params` (assíncrono), então é lido aqui. */
async function RastreadorDoSlug({ params }: { params: PageProps<"/[slug]/confirmado">["params"] }) {
  const { slug } = await params;
  return <RastreadorDeVisitas slug={slug} />;
}

/**
 * Mostra o resumo gravado pela Server Action (cookie httpOnly, 10 min). O papel anon não lê
 * `bookings`, então nome do serviço, do profissional e do negócio vêm das tabelas públicas.
 */
async function Confirmacao({ params }: PageProps<"/[slug]/confirmado">) {
  await connection();
  const { slug } = await params;
  const jar = await cookies();
  const resumo = lerConfirmacao(jar.get(NOME_COOKIE_CONFIRMACAO)?.value, slug);

  if (!resumo) {
    return (
      <Card className="space-y-4 text-center">
        <h1 className="text-xl font-semibold">Não encontramos os dados desta reserva</h1>
        <p className="text-muted">Se você acabou de reservar, confira seu e-mail.</p>
        <ButtonLink href={`/${slug}`}>Fazer outra reserva</ButtonLink>
      </Card>
    );
  }

  const negocio = await buscarNegocioPorSlug(slug);
  if (!negocio) notFound();

  const [servico, nomeProfissional] = await Promise.all([
    buscarServico(negocio.id, resumo.servicoId),
    buscarNomeProfissional(negocio.id, resumo.staffId),
  ]);

  return (
    <section className={`${CARTAO} space-y-5`}>
      <div className="relative overflow-hidden space-y-1 rounded-2xl bg-green-soft p-5 text-center motion-safe:after:absolute motion-safe:after:inset-0 motion-safe:after:pointer-events-none motion-safe:after:opacity-30 motion-safe:after:content-['✦_·_✧_·_✦'] motion-safe:after:text-green-strong motion-safe:after:animate-pulse motion-reduce:after:hidden">
        <CheckCircle2 aria-hidden="true" className="mx-auto size-14 text-green-strong" />
        <Lozenge tone="success">Reserva confirmada</Lozenge>
        <h1 className="text-2xl font-semibold tracking-tight">Até lá, {resumo.primeiroNome}!</h1>
        <p className="text-sm text-subtle">Código: {resumo.bookingId.slice(0, 8).toUpperCase()}</p>
      </div>

      <dl className="space-y-3 text-base">
        <Linha titulo="Negócio" valor={negocio.name} />
        <Linha titulo="Serviço" valor={servico ? `${servico.name} (${formatarDuracao(servico.duration_minutes)})` : "—"} />
        <Linha titulo="Profissional" valor={nomeProfissional ?? "—"} />
        <Linha
          titulo="Quando"
          valor={`${formatarDataLonga(resumo.inicio, negocio.timezone)} às ${formatarHora(resumo.inicio, negocio.timezone)}`}
        />
      </dl>

      <p className="rounded-xl bg-hover p-3 text-sm text-muted">
        Enviamos a confirmação para o seu e-mail, com o link para cancelar ou remarcar.
      </p>
    </section>
  );
}

function Linha({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border pb-3 last:border-0">
      <dt className="text-sm text-subtle">{titulo}</dt>
      <dd className="font-medium">{valor}</dd>
    </div>
  );
}

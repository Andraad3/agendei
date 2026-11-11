import { Suspense } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CARTAO, BOTAO_PRIMARIO } from "@/components/booking/estilos";
import { formatarDataLonga, formatarHora, formatarDuracao } from "@/components/booking/datas";
import { lerConfirmacao, NOME_COOKIE_CONFIRMACAO } from "@/components/booking/confirmacao";
import { buscarNegocioPorSlug, buscarNomeProfissional, buscarServico } from "../_lib/consultas";

export default function PaginaConfirmada(props: PageProps<"/[slug]/confirmado">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-8">
      <Suspense fallback={<div className={`${CARTAO} h-64 animate-pulse`} aria-busy="true" />}>
        <Confirmacao {...props} />
      </Suspense>
    </main>
  );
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
      <section className={`${CARTAO} space-y-4 text-center`}>
        <h1 className="text-xl font-semibold">Não encontramos os dados desta reserva</h1>
        <p className="text-zinc-600">Se você acabou de reservar, confira seu e-mail.</p>
        <Link href={`/${slug}`} className={BOTAO_PRIMARIO}>
          Fazer outra reserva
        </Link>
      </section>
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
      <div className="space-y-1 text-center">
        <span aria-hidden="true" className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">✓</span>
        <p className="text-sm font-medium text-emerald-700">Reserva confirmada</p>
        <h1 className="text-2xl font-semibold tracking-tight">Até lá, {resumo.primeiroNome}!</h1>
        <p className="text-sm text-zinc-500">Código: {resumo.bookingId.slice(0, 8).toUpperCase()}</p>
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

      <p className="rounded-xl bg-zinc-100 p-3 text-sm text-zinc-700">
        Enviamos a confirmação para o seu e-mail, com o link para cancelar ou remarcar.
      </p>
    </section>
  );
}

function Linha({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-zinc-100 pb-3 last:border-0">
      <dt className="text-sm text-zinc-500">{titulo}</dt>
      <dd className="font-medium">{valor}</dd>
    </div>
  );
}

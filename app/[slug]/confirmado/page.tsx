import { Suspense } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CARTAO, BOTAO_PRIMARIO } from "@/components/booking/estilos";
import { formatarDataLonga, formatarHora, formatarDuracao } from "@/components/booking/datas";
import { lerConfirmacao, NOME_COOKIE_CONFIRMACAO } from "@/components/booking/confirmacao";
import { createPublicClient } from "@/lib/supabase/public";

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
 * Mostra o resumo gravado pela Server Action (cookie httpOnly, 10 min). O `anon` não lê
 * `bookings`, então nome do serviço, do profissional e do negócio vêm das tabelas públicas.
 */
async function Confirmacao({ params }: PageProps<"/[slug]/confirmado">) {
  const { slug } = await params;
  const jar = await cookies();
  const resumo = lerConfirmacao(jar.get(NOME_COOKIE_CONFIRMACAO)?.value, slug);

  if (!resumo) {
    return (
      <section className={`${CARTAO} space-y-4 text-center`}>
        <h1 className="text-xl font-semibold">Não encontramos os dados desta reserva</h1>
        <p className="text-zinc-600 dark:text-zinc-400">Se você acabou de reservar, confira seu e-mail.</p>
        <Link href={`/${slug}`} className={BOTAO_PRIMARIO}>
          Fazer outra reserva
        </Link>
      </section>
    );
  }

  const sb = createPublicClient();
  const { data: negocio } = await sb.from("businesses").select("id, name, timezone").eq("slug", slug).maybeSingle();
  if (!negocio) notFound();

  const [{ data: servico }, { data: profissional }] = await Promise.all([
    sb.from("services").select("name, duration_minutes").eq("id", resumo.servicoId).eq("business_id", negocio.id).maybeSingle(),
    sb.from("staff").select("name").eq("id", resumo.staffId).eq("business_id", negocio.id).maybeSingle(),
  ]);

  return (
    <section className={`${CARTAO} space-y-5`}>
      <div className="space-y-1">
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Reserva confirmada</p>
        <h1 className="text-2xl font-semibold tracking-tight">Até lá, {resumo.primeiroNome}!</h1>
        <p className="text-sm text-zinc-500">Código: {resumo.bookingId.slice(0, 8).toUpperCase()}</p>
      </div>

      <dl className="space-y-3 text-base">
        <Linha titulo="Negócio" valor={negocio.name} />
        <Linha titulo="Serviço" valor={servico ? `${servico.name} (${formatarDuracao(servico.duration_minutes)})` : "—"} />
        <Linha titulo="Profissional" valor={profissional?.name ?? "—"} />
        <Linha
          titulo="Quando"
          valor={`${formatarDataLonga(resumo.inicio, negocio.timezone)} às ${formatarHora(resumo.inicio, negocio.timezone)}`}
        />
      </dl>

      <p className="rounded-xl bg-zinc-100 p-3 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
        Enviamos a confirmação para o seu e-mail, com o link para cancelar ou remarcar.
      </p>
    </section>
  );
}

function Linha({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-zinc-100 pb-3 last:border-0 dark:border-zinc-800">
      <dt className="text-sm text-zinc-500">{titulo}</dt>
      <dd className="font-medium">{valor}</dd>
    </div>
  );
}

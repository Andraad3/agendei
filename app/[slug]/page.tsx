import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { AtSign, MapPin, MessageCircle } from "lucide-react";
import {
  PassoDados,
  PassoDia,
  PassoHorario,
  PassoProfissional,
  PassoServico,
} from "@/components/booking/passos";
import { caminhoPublico, montarUrl, type ParamsReserva } from "@/components/booking/rotas";
import { proximosDias } from "@/components/booking/datas";
import { CARTAO, estiloDestaque } from "@/components/booking/estilos";
import { getAvailability } from "@/lib/db/availability";
import { urlAbsolutaDaFoto, urlDaFoto } from "@/lib/fotos/url";
import { listarFotosDosServicos } from "@/lib/fotos/servicos-publicos";
import { fotosParaGaleria } from "./_lib/fotos";
import { FotoComFallback } from "@/components/ui/foto-com-fallback";
import { dia as lerDia, instante } from "@/lib/validation/booking";
import {
  buscarNegocioPorSlug,
  listarProfissionais,
  listarServicos,
  type NegocioPublico,
} from "./_lib/consultas";

async function negocioSlug(slug: string) {
  return buscarNegocioPorSlug(slug);
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const negocio = await negocioSlug(slug);
  if (!negocio) return {};
  const foto = urlAbsolutaDaFoto(negocio.photo_key);
  return {
    title: `${negocio.name} · Agende online`,
    description: negocio.bio ?? undefined,
    ...(foto ? { openGraph: { images: [{ url: foto }] } } : {}),
  };
}

// Rota bloqueante: a busca do negócio roda antes do envio, então `notFound()` sai com 404
// de verdade (dentro de um <Suspense> sairia 200 com a página de não encontrado).
export const instant = false;

export default async function PaginaReserva({ params, searchParams }: PageProps<"/[slug]">) {
  // Lê o banco no pedido, nunca no pré-render (a agenda muda a cada reserva).
  await connection();
  const { slug } = await params;
  const sp = await searchParams;
  const temServico = Array.isArray(sp.servico) ? sp.servico.length > 0 : Boolean(sp.servico);
  const negocio = await buscarNegocioPorSlug(slug);
  if (!negocio) notFound();

  return (
    <main
      className="hero-mesh min-h-screen w-full flex-1 bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--accent)_32%,white),transparent_55%),radial-gradient(ellipse_at_bottom_right,color-mix(in_srgb,var(--accent-neighbor)_25%,white),transparent_55%),white] px-4 py-8 md:py-12"
      style={estiloDestaque(negocio.accent_color)}
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 rounded-3xl bg-white/90 p-5 shadow-lg md:p-7">
        {!temServico && (
          <header className="text-center">
            <div
              className="mx-auto mb-4 flex size-24 items-center justify-center overflow-hidden rounded-full border-4 border-white text-3xl font-semibold text-white shadow-[0_0_0_4px_var(--accent-neighbor)]"
              style={{ background: "linear-gradient(135deg,var(--accent),var(--accent-neighbor))" }}
              aria-hidden="true"
            >
              <FotoDoNegocio nome={negocio.name} chave={negocio.photo_key} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{negocio.name}</h1>
            {negocio.bio && <p className="mt-2 text-sm text-muted">{negocio.bio}</p>}
            <div className="mt-4 flex justify-center gap-4">
              {negocio.whatsapp && (
                <a
                  aria-label="WhatsApp"
                  target="_blank"
                  rel="noopener"
                  href={`https://wa.me/${negocio.whatsapp}`}
                  className="flex size-11 items-center justify-center rounded-full bg-green-strong text-white shadow-sm"
                >
                  <MessageCircle className="size-5" />
                </a>
              )}
              {negocio.instagram && (
                <a
                  aria-label="Instagram"
                  target="_blank"
                  rel="noopener"
                  href={`https://instagram.com/${negocio.instagram}`}
                  className="flex size-11 items-center justify-center rounded-full bg-gradient-to-br from-magenta-strong to-orange-strong text-white shadow-sm"
                >
                  <AtSign className="size-5" />
                </a>
              )}
              {negocio.address && (
                <a
                  aria-label="Ver endereço no mapa"
                  target="_blank"
                  rel="noopener"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(negocio.address)}`}
                  className="flex size-11 items-center justify-center rounded-full bg-red-strong text-white shadow-sm"
                >
                  <MapPin className="size-5" />
                </a>
              )}
            </div>
          </header>
        )}
        <div className="rounded-[2rem] p-1">
          <Suspense fallback={<EsqueletoReserva />}>
            <Fluxo slug={slug} negocio={negocio} searchParams={searchParams} />
          </Suspense>
        </div>
        <footer className="mt-auto pt-4 text-center text-xs text-subtle">
          Agendado com <Link href="/" className="font-medium underline">Agendei</Link>
        </footer>
      </div>
    </main>
  );
}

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
  negocio: NegocioPublico;
  searchParams: PageProps<"/[slug]">["searchParams"];
}) {
  const sp = await searchParams;
  const valor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const base = { caminho: caminhoPublico(slug), nomeNegocio: negocio.name, fuso: negocio.timezone, accentColor: negocio.accent_color, paginaNegocio: `/${slug}` };

  const listaServicos = await listarServicos(negocio.id);
  // Fotos só dos serviços ativos da lista (a RLS também filtra): capa no botão e galeria no passo seguinte.
  const fotosDosServicos = fotosParaGaleria(await listarFotosDosServicos(listaServicos.map((s) => s.id)));

  const params0: ParamsReserva = {
    servico: valor(sp.servico),
    profissional: valor(sp.profissional),
    dia: valor(sp.dia),
    inicio: valor(sp.inicio),
  };

  const servico = listaServicos.find((s) => s.id === params0.servico);
  if (!servico) {
    return <PassoServico {...base} servicos={listaServicos} fotos={fotosDosServicos} />;
  }

  const profissionais = (await listarProfissionais(negocio.id, servico.id)).map((p) => ({
    id: p.id,
    name: p.name,
    fotoUrl: urlDaFoto(p.photo_key),
  }));

  const profissional =
    params0.profissional === "any" || profissionais.some((p) => p.id === params0.profissional)
      ? params0.profissional
      : undefined;
  if (!profissional) {
    return (
      <PassoProfissional
        {...base}
        servico={servico}
        profissionais={profissionais}
        galeria={fotosDosServicos[servico.id]}
      />
    );
  }

  const paramsProfissional: ParamsReserva = { servico: servico.id, profissional };
  const dia = lerDia(params0.dia);
  if (!dia) {
    return (
      <PassoDia
        {...base}
        params={paramsProfissional}
        resumoServico={`${servico.name} · ${servico.duration_minutes} min`}
        resumoProfissional={profissional === "any" ? "Qualquer profissional" : profissionais.find((p) => p.id === profissional)?.name}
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
        resumoServico={`${servico.name} · ${servico.duration_minutes} min`}
        resumoProfissional={profissional === "any" ? "Qualquer profissional" : profissionais.find((p) => p.id === profissional)?.name}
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

/** Foto do negócio no cabeçalho; sem foto (ou se falhar), as iniciais em gradiente. */
function FotoDoNegocio({ nome, chave }: { nome: string; chave: string | null }) {
  const iniciais = nome.split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  const url = urlDaFoto(chave);
  if (!url) return iniciais;
  return (
    <FotoComFallback
      src={url}
      alt=""
      tamanho={96}
      className="size-full object-cover"
      fallback={iniciais}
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

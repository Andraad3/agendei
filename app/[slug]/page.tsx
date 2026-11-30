import { Suspense, type CSSProperties } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import {
  PassoDados,
  PassoDia,
  PassoHorario,
  PassoProfissional,
} from "@/components/booking/passos";
import { caminhoPublico, montarUrl, type ParamsReserva } from "@/components/booking/rotas";
import { proximosDias } from "@/components/booking/datas";
import { estiloDestaque } from "@/components/booking/estilos";
import { BotaoCompartilhar } from "@/components/booking/botao-compartilhar";
import { RastreadorDeVisitas } from "@/components/analytics/rastreador";
import {
  BilheteDestaque,
  BilheteEmBreve,
  BilheteSemVaga,
  ContatosDaVitrine,
  ListaDeBilhetes,
  RodapeDaMarca,
  SeloStatus,
} from "@/components/booking/vitrine";
import { FundoBanner } from "@/components/booking/fundo-banner";
import { getAvailability, getAvailabilityByDay } from "@/lib/db/availability";
import { urlAbsolutaDaFoto, urlDaFoto } from "@/lib/fotos/url";
import { listarFotosDosServicos } from "@/lib/fotos/servicos-publicos";
import { fotosParaGaleria } from "./_lib/fotos";
import { CarregandoReserva, MolduraReserva } from "@/components/booking/moldura";
import { FotoComFallback } from "@/components/ui/foto-com-fallback";
import { letrasDoCartaz } from "@/lib/vitrine";
import { dia as lerDia, instante } from "@/lib/validation/booking";
import {
  buscarNegocioPorSlug,
  listarProfissionais,
  listarServicos,
  type NegocioPublico,
  type ServicoPublico,
} from "./_lib/consultas";
import { carregarVitrine } from "./_lib/vitrine";

/** Fundo sem banner: a cor cheia do negócio. */
const FUNDO_SEM_BANNER = "bg-[var(--negocio-fundo)]";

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

// `instant = false` só desliga a validação de navegação instantânea; não muda o status HTTP. A 404
// de slug inexistente sai do proxy (proxy.ts), antes do shell. O notFound() abaixo cobre só a
// corrida em que o negócio some entre o proxy e a página: essa resposta sai 200, com noindex.
export const instant = false;

export default async function PaginaReserva({ params, searchParams }: PageProps<"/[slug]">) {
  // Lê o banco no pedido, nunca no pré-render (a agenda muda a cada reserva).
  await connection();
  const { slug } = await params;
  const sp = await searchParams;
  const servicoId = Array.isArray(sp.servico) ? sp.servico[0] : sp.servico;
  const negocio = await buscarNegocioPorSlug(slug);
  if (!negocio) notFound();

  // Um serviço ausente ou desativado volta à vitrine do próprio negócio.
  const servico = servicoId ? (await listarServicos(negocio.id)).find((s) => s.id === servicoId) : undefined;
  const fundo = urlDaFoto(negocio.banner_key);
  const comBanner = fundo !== null;
  const mapaUrl = negocio.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(negocio.address)}`
    : null;

  if (!servico) {
    return (
      <main
        className={`vitrine sobre-negocio relative isolate flex min-h-screen w-full flex-1 flex-col ${comBanner ? "" : FUNDO_SEM_BANNER}`}
        style={estiloDestaque(negocio.accent_color)}
      >
        {fundo && <FundoBanner url={fundo} tint={negocio.banner_tint} />}
        <Suspense fallback={null}>
          <RastreadorDeVisitas slug={slug} />
        </Suspense>
        <div className="vitrine-grade">
          <div className="flex items-center justify-between gap-4">
            <LogoDoNegocio nome={negocio.name} chave={negocio.photo_key} />
            <BotaoCompartilhar titulo={negocio.name} comBanner={comBanner} />
          </div>
          <header className="vitrine-cartaz">
            <h1
              className="vitrine-nome font-display font-black uppercase"
              style={{
                "--cartaz-letras": letrasDoCartaz(negocio.name, 3),
                "--cartaz-letras-lg": letrasDoCartaz(negocio.name, negocio.name.length > 24 ? 2 : 1),
              } as CSSProperties}
            >
              {negocio.name}
            </h1>
            <div className="vitrine-sobre">
              {negocio.bio && <p className="vitrine-bio">{negocio.bio}</p>}
              <p className="vitrine-fatos">
                <Suspense fallback={<span className="inline-block h-5 w-32" />}>
                  <StatusDaVitrine negocio={negocio} />
                </Suspense>
                {negocio.address && <span>{negocio.address}</span>}
              </p>
            </div>
          </header>
          <Suspense fallback={<EsqueletoVitrine />}>
            <CorpoDaVitrine slug={slug} negocio={negocio} mapaUrl={mapaUrl} />
          </Suspense>
          <RodapeDaMarca />
        </div>
      </main>
    );
  }

  return (
    <MolduraReserva cor={negocio.accent_color} banner={fundo} tint={negocio.banner_tint}>
      <Suspense fallback={null}>
        <RastreadorDeVisitas slug={slug} />
      </Suspense>
      <Suspense fallback={<CarregandoReserva />}>
        <Fluxo slug={slug} negocio={negocio} servico={servico} sp={sp} />
      </Suspense>
    </MolduraReserva>
  );
}

async function StatusDaVitrine({ negocio }: { negocio: NegocioPublico }) {
  const { status } = await carregarVitrine(negocio.id, negocio.timezone);
  return <SeloStatus status={status} />;
}

/** Ticket principal, serviços e contatos: chegam por streaming, sem atrasar o cartaz. */
async function CorpoDaVitrine({ slug, negocio, mapaUrl }: { slug: string; negocio: NegocioPublico; mapaUrl: string | null }) {
  const { servicos, destaque } = await carregarVitrine(negocio.id, negocio.timezone);
  const fotos = fotosParaGaleria(await listarFotosDosServicos(servicos.map((s) => s.id)));
  const caminho = caminhoPublico(slug);
  return (
    <div className="vitrine-corpo">
      <div className="vitrine-principal">
        {servicos.length === 0 ? (
          <BilheteEmBreve />
        ) : destaque ? (
          <BilheteDestaque
            caminho={caminho}
            fuso={negocio.timezone}
            agora={new Date()}
            servico={destaque.servico}
            profissional={destaque.profissional}
            staffId={destaque.staffId}
            dia={destaque.dia}
            inicio={destaque.inicio}
          />
        ) : (
          <BilheteSemVaga />
        )}
      </div>
      <div className="vitrine-lista">
        {servicos.length > 0 && (
          <section id="servicos" aria-labelledby="titulo-servicos" className="scroll-mt-4">
            <h2 id="titulo-servicos" className="mb-3 font-display text-3xl font-extrabold leading-none lg:text-4xl">Agende um horário</h2>
            <ListaDeBilhetes caminho={caminho} servicos={servicos} fotos={fotos} />
          </section>
        )}
        <ContatosDaVitrine whatsapp={negocio.whatsapp} instagram={negocio.instagram} mapaUrl={mapaUrl} />
      </div>
    </div>
  );
}

function EsqueletoVitrine() {
  return (
    <div className="vitrine-corpo" aria-busy="true" aria-label="Carregando horários">
      <div className="vitrine-principal"><div className="h-44 rounded-lg bg-[var(--cor-ticket)] opacity-40 motion-safe:animate-pulse lg:h-96" /></div>
      <div className="vitrine-lista">
        {[0, 1, 2].map((i) => <div key={i} className="h-20 rounded-lg bg-[var(--cor-ticket-claro)] opacity-30 motion-safe:animate-pulse" />)}
      </div>
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

/**
 * Decide a etapa pela querystring: servico → profissional → dia → inicio (dados).
 * Cada etapa só renderiza com os passos anteriores válidos.
 */
async function Fluxo({
  slug,
  negocio,
  servico,
  sp,
}: {
  slug: string;
  negocio: NegocioPublico;
  servico: ServicoPublico;
  sp: Awaited<PageProps<"/[slug]">["searchParams"]>;
}) {
  const valor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const caminho = caminhoPublico(slug);
  const base = { caminho, nomeNegocio: negocio.name, fuso: negocio.timezone, paginaNegocio: caminho, foto: urlDaFoto(negocio.photo_key) };
  const idProfissional = valor(sp.profissional);

  const profissionais = (await listarProfissionais(negocio.id, servico.id)).map((p) => ({
    id: p.id,
    name: p.name,
    fotoUrl: urlDaFoto(p.photo_key),
  }));

  const profissional =
    idProfissional === "any" || profissionais.some((p) => p.id === idProfissional)
      ? idProfissional
      : undefined;
  if (!profissional) {
    const fotos = fotosParaGaleria(await listarFotosDosServicos([servico.id]));
    return (
      <PassoProfissional
        {...base}
        servico={servico}
        profissionais={profissionais}
        galeria={fotos[servico.id]}
      />
    );
  }

  const paramsProfissional: ParamsReserva = { servico: servico.id, profissional };
  const disponibilidade = { businessId: negocio.id, serviceId: servico.id, staffId: profissional };
  const nomeProfissional = profissional === "any" ? "Qualquer profissional" : profissionais.find((p) => p.id === profissional)?.name ?? "";
  const dia = lerDia(valor(sp.dia));
  if (!dia) {
    const dias = await getAvailabilityByDay(disponibilidade, proximosDias(new Date(), negocio.timezone));
    return (
      <PassoDia
        {...base}
        params={paramsProfissional}
        servico={servico}
        nomeProfissional={nomeProfissional}
        dias={dias.map(({ slots, ...d }) => ({ ...d, vagas: slots.length }))}
        voltar={montarUrl(base.caminho, { servico: servico.id })}
      />
    );
  }

  const urlHorarios = montarUrl(base.caminho, { ...paramsProfissional, dia });
  const urlDias = montarUrl(caminho, paramsProfissional);
  const inicio = instante(valor(sp.inicio));
  const slots = await getAvailability({ ...disponibilidade, date: dia });

  if (!inicio) {
    const avisoIndisponivel =
      valor(sp.erro) === "indisponivel" ? "Esse horário não está mais disponível. Escolha outro." : undefined;
    return (
      <PassoHorario
        {...base}
        params={paramsProfissional}
        servico={servico}
        nomeProfissional={nomeProfissional}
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
      urlDias={urlDias}
    />
  );
}

/** Logo do negócio no topo. Sem foto não há selo de iniciais: o nome no cartaz já é a marca. */
function LogoDoNegocio({ nome, chave }: { nome: string; chave: string | null }) {
  const url = urlDaFoto(chave);
  if (!url) return <span />;
  return (
    <span className="size-14 shrink-0 overflow-hidden rounded-lg bg-ticket shadow-md lg:size-16">
      <FotoComFallback src={url} alt={`Logo de ${nome}`} tamanho={64} className="size-full object-cover" fallback={<span />} />
    </span>
  );
}

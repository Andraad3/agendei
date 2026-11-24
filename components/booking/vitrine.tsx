import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, AtSign, CalendarClock, MapPin, MessageCircle, Scissors } from "lucide-react";
import { Logo, Ticket } from "@/components/marca";
import { FotoComFallback } from "@/components/ui/foto-com-fallback";
import { addLocalDays } from "@/lib/time";
import type { StatusNegocio } from "@/lib/vitrine";
import { diaLocal, formatarDuracao, formatarHora, formatarPrecoCurto, rotuloDia } from "./datas";
import type { FotoDaGaleria } from "./galeria-servico";
import { montarUrl } from "./rotas";

type ServicoVitrine = { id: string; name: string; duration_minutes: number; price_cents: number };

/** Status real de funcionamento. O ponto cheio indica aberto; o texto diz tudo sem depender da cor. */
export function SeloStatus({ status }: { status: StatusNegocio | null }) {
  if (!status) return null;
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <span aria-hidden="true" className={`size-2.5 rounded-full border-2 border-[var(--cor-ticket)] ${status.aberto ? "bg-[var(--cor-ticket)]" : ""}`} />
      {status.rotulo}
    </span>
  );
}

function quandoFoi(dia: string, fuso: string, agora: Date): { curto: string; frase: string } {
  const hoje = diaLocal(agora, fuso);
  const amanha = addLocalDays(hoje, 1);
  if (dia === hoje) return { curto: "Hoje", frase: "hoje" };
  if (dia === amanha) return { curto: "Amanhã", frase: "amanhã" };
  const r = rotuloDia(dia);
  const texto = `${r.semana}, ${r.numero} ${r.mes}`;
  return { curto: texto.charAt(0).toUpperCase() + texto.slice(1), frase: texto };
}

/** Bilhete principal: leva direto aos dados da reserva, com serviço, profissional e horário já escolhidos. */
export function BilheteDestaque({
  caminho, fuso, agora, servico, profissional, staffId, dia, inicio,
}: {
  caminho: string; fuso: string; agora: Date; servico: ServicoVitrine; profissional: string; staffId: string; dia: string; inicio: string;
}) {
  const hora = formatarHora(inicio, fuso);
  const quando = quandoFoi(dia, fuso, agora);
  const preco = formatarPrecoCurto(servico.price_cents);
  return (
    <div className="vitrine-entrada">
      <Ticket
        as={Link}
        href={montarUrl(caminho, { servico: servico.id, profissional: staffId, dia, inicio })}
        aria-label={`Reservar ${servico.name}, ${quando.frase} às ${hora} com ${profissional}, ${preco}`}
        data-evento="service_click"
        data-servico={servico.id}
        className="bilhete-heroi bilhete-toque"
        canhoto={
          <>
            <span data-longo={preco.length > 7 ? "" : undefined} className="bilhete-heroi-preco font-display font-black leading-none">{preco}</span>
            <span className="bilhete-heroi-acao">Reservar</span>
          </>
        }
      >
        <span className="bilhete-heroi-rotulo font-semibold">Próximo horário livre</span>
        <span className="bilhete-heroi-hora font-display font-black">{hora}</span>
        <span className="bilhete-heroi-linha font-semibold">{quando.curto} com {profissional}</span>
        <span className="bilhete-heroi-linha">{servico.name}, {formatarDuracao(servico.duration_minutes)}</span>
      </Ticket>
    </div>
  );
}

/** Sem vaga na janela do fluxo: o bilhete continua de pé e aponta para os serviços. */
export function BilheteSemVaga() {
  return (
    <div className="vitrine-entrada">
      <Ticket
        as="a"
        href="#servicos"
        tom="claro"
        className="bilhete-heroi bilhete-toque"
        canhoto={<CalendarClock aria-hidden="true" className="size-9 lg:size-20" strokeWidth={1.5} />}
      >
        <span className="bilhete-heroi-rotulo font-semibold">Agenda cheia por enquanto</span>
        <span className="bilhete-heroi-aviso font-display font-black">Sem vaga nos próximos 14 dias</span>
        <span className="bilhete-heroi-linha inline-flex items-center gap-1.5 font-semibold">
          Escolher um serviço <ArrowDown aria-hidden="true" className="size-4" />
        </span>
      </Ticket>
    </div>
  );
}

/** Negócio ainda sem serviços: um bilhete em branco, sem cara de erro. */
export function BilheteEmBreve() {
  return (
    <div className="vitrine-entrada">
      <Ticket tom="claro" className="bilhete-heroi" canhoto={<span className="bilhete-heroi-preco font-display font-black leading-none">Em breve</span>}>
        <span className="bilhete-heroi-rotulo font-semibold">Agenda em preparação</span>
        <span className="bilhete-heroi-aviso font-display font-black">Os horários abrem logo</span>
        <span className="bilhete-heroi-linha">Este negócio ainda não tem serviços disponíveis.</span>
      </Ticket>
    </div>
  );
}

/** Serviços como bilhetes. O nome acessível segue "Nome duração · preço". */
export function ListaDeBilhetes({
  caminho, servicos, fotos,
}: {
  caminho: string; servicos: ServicoVitrine[]; fotos: Record<string, FotoDaGaleria[]>;
}) {
  return (
    <ul className="grid gap-2.5">
      {servicos.map((s) => {
        const capa = fotos[s.id]?.[0];
        return (
          <li key={s.id}>
            <Ticket
              as={Link}
              href={montarUrl(caminho, { servico: s.id })}
              tom="claro"
              data-evento="service_click"
              data-servico={s.id}
              className="bilhete-servico bilhete-toque"
              canhoto={<PrecoDoBilhete centavos={s.price_cents} />}
            >
              <span className="flex min-w-0 items-center gap-3">
                {capa && (
                  <span aria-hidden="true" className="size-14 shrink-0 overflow-hidden rounded-md bg-ticket">
                    <FotoComFallback src={capa.url} alt="" tamanho={56} className="size-full object-cover" fallback={<Scissors size={18} />} />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="line-clamp-2 block text-base font-bold leading-tight lg:text-lg">{s.name}</span>
                  <span className="mt-0.5 block text-sm">{formatarDuracao(s.duration_minutes)}<span className="sr-only"> · </span></span>
                </span>
              </span>
            </Ticket>
          </li>
        );
      })}
    </ul>
  );
}

function PrecoDoBilhete({ centavos }: { centavos: number }) {
  const preco = formatarPrecoCurto(centavos);
  return <span data-longo={preco.length > 7 ? "" : undefined} className="bilhete-servico-preco font-display font-black">{preco}</span>;
}

/** Contatos: abaixo dos serviços e com menos peso que reservar. */
export function ContatosDaVitrine({
  whatsapp, instagram, mapaUrl,
}: {
  whatsapp: string | null; instagram: string | null; mapaUrl: string | null;
}) {
  if (!whatsapp && !instagram && !mapaUrl) return null;
  return (
    <nav aria-label="Contato e localização">
      <ul className="flex flex-wrap gap-x-5">
        {whatsapp && <Contato href={`https://wa.me/${whatsapp}`} evento="whatsapp_click" icone={<MessageCircle aria-hidden="true" className="size-5" />}>WhatsApp</Contato>}
        {instagram && <Contato href={`https://instagram.com/${instagram}`} evento="instagram_click" icone={<AtSign aria-hidden="true" className="size-5" />}>Instagram</Contato>}
        {mapaUrl && <Contato href={mapaUrl} evento="map_click" icone={<MapPin aria-hidden="true" className="size-5" />}>Ver endereço no mapa</Contato>}
      </ul>
    </nav>
  );
}

function Contato({ href, evento, icone, children }: { href: string; evento: string; icone: ReactNode; children: ReactNode }) {
  return (
    <li>
      <a target="_blank" rel="noopener" href={href} data-evento={evento} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline">
        {icone}
        {children}
      </a>
    </li>
  );
}

/** Gancho de marca no fim da página. */
export function RodapeDaMarca() {
  return (
    <footer>
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline">
        Reservas por <Logo altura={18} />
      </Link>
    </footer>
  );
}

import type { ReactNode } from "react";
import { AtSign, MapPin, MessageCircle } from "lucide-react";
import { BOTAO_PILULA } from "./estilos";

/**
 * Cabeçalho da página pública (E4): avatar com anel branco, nome, bio e endereço, e logo abaixo os
 * contatos em pílulas de largura total. Com banner, o texto é claro (sobre a camada escura); sem
 * banner, segue as cores de hoje. O nome acessível dos links é o próprio texto visível.
 */
export function CabecalhoPublico({
  comBanner,
  nome,
  bio,
  endereco,
  avatar,
  whatsapp,
  instagram,
  mapaUrl,
}: {
  comBanner: boolean;
  nome: string;
  bio: string | null;
  endereco: string | null;
  /** O avatar (foto ou iniciais), já pronto pelo servidor. */
  avatar: ReactNode;
  whatsapp: string | null;
  instagram: string | null;
  /** Link do mapa com o endereço. Null quando o negócio não tem endereço. */
  mapaUrl: string | null;
}) {
  const textoPrincipal = comBanner ? "text-white" : "text-text";
  const textoSecundario = comBanner ? "text-white/90" : "text-muted";
  const temContato = Boolean(whatsapp || instagram || mapaUrl);

  return (
    <div className={`flex w-full flex-col items-center gap-4 text-center ${textoPrincipal}`}>
      <header className="flex flex-col items-center gap-3">
        <div
          aria-hidden="true"
          className="grid size-24 place-items-center overflow-hidden rounded-full text-3xl font-semibold text-white shadow-lg ring-4 ring-white/90"
          style={{ background: "linear-gradient(135deg,var(--accent),var(--accent-neighbor))" }}
        >
          {avatar}
        </div>
        <h1 className="text-2xl font-bold tracking-tight">{nome}</h1>
        {bio && <p className={`max-w-prose text-sm ${textoSecundario}`}>{bio}</p>}
        {endereco && <p className={`text-sm ${textoSecundario}`}>{endereco}</p>}
      </header>

      {temContato && (
        <nav aria-label="Contato e localização" className="w-full">
          <ul className="flex w-full flex-col gap-3">
            {whatsapp && (
              <li>
                <a target="_blank" rel="noopener" href={`https://wa.me/${whatsapp}`} className={BOTAO_PILULA} data-evento="whatsapp_click">
                  <MessageCircle aria-hidden="true" className="size-5 shrink-0 text-green-strong" />
                  WhatsApp
                </a>
              </li>
            )}
            {instagram && (
              <li>
                <a target="_blank" rel="noopener" href={`https://instagram.com/${instagram}`} className={BOTAO_PILULA} data-evento="instagram_click">
                  <AtSign aria-hidden="true" className="size-5 shrink-0 text-magenta-strong" />
                  Instagram
                </a>
              </li>
            )}
            {mapaUrl && (
              <li>
                <a target="_blank" rel="noopener" href={mapaUrl} className={BOTAO_PILULA} data-evento="map_click">
                  <MapPin aria-hidden="true" className="size-5 shrink-0 text-red-strong" />
                  Ver endereço no mapa
                </a>
              </li>
            )}
          </ul>
        </nav>
      )}
    </div>
  );
}

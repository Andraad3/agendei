import { estiloDoTema } from "@/lib/tema/negocio";

/**
 * Prévia ao vivo do banner: um celular em miniatura (9:19) com o fundo, a camada escura, o avatar,
 * o nome, a bio e dois botões em pílula falsos. Mostra o que o cliente vê na página pública, antes
 * de salvar. É decorativa: quem lê a tela recebe o texto ao lado (ver BannerSecao).
 */
export function PreviaBanner({
  fundo,
  tint,
  nome,
  bio,
  destaque,
}: {
  /** URL da imagem (a salva ou a escolhida agora). Null mostra o fundo de cor de destaque. */
  fundo: string | null;
  /** Cor média do banner salvo, enquanto a imagem carrega. */
  tint: string | null;
  nome: string;
  bio: string;
  destaque: string;
}) {
  const inicial = (nome.trim()[0] ?? "N").toUpperCase();

  return (
    <div aria-hidden="true" className="flex flex-col items-center">
      <div
        className="relative aspect-[9/19] w-[220px] overflow-hidden rounded-[2.25rem] border-[6px] border-text shadow-lg"
        style={{ ...estiloDoTema(destaque), backgroundColor: fundo ? (tint ?? "var(--negocio-fundo)") : "var(--negocio-fundo)" }}
      >
        {fundo ? (
          // Decorativa (aria-hidden acima). Mesmo recurso da página pública: a imagem cobre o celular.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fundo} alt="" className="absolute inset-0 size-full object-cover" />
        ) : null}
        <div className="camada-banner absolute inset-0" />
        <div className="relative flex h-full flex-col items-center px-4 pt-8 text-center text-white">
          <span
            className="grid size-14 place-items-center rounded-full border-2 border-white bg-ticket text-lg font-semibold text-ticket-tinta"
          >
            {inicial}
          </span>
          <p className="mt-3 line-clamp-2 text-sm font-bold leading-tight">{nome.trim() || "Seu negócio"}</p>
          {bio.trim() && <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-white/90">{bio}</p>}
          <div className="mt-auto mb-6 flex w-full flex-col gap-2">
            <span className="flex h-9 items-center justify-center rounded-full bg-ticket text-xs font-semibold text-ticket-tinta shadow-sm">
              Escolher serviço
            </span>
            <span className="flex h-9 items-center justify-center rounded-full bg-surface text-xs font-semibold text-text shadow-sm">
              WhatsApp
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}


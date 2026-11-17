import { ACCENT_COLORS, ACCENT_HEX, type AccentColor } from "@/lib/validation/business-profile";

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
  const cor = corDeDestaque(destaque);
  const inicial = (nome.trim()[0] ?? "N").toUpperCase();

  return (
    <div aria-hidden="true" className="flex flex-col items-center">
      <div
        className="relative aspect-[9/19] w-[220px] overflow-hidden rounded-[2.25rem] border-[6px] border-zinc-800 shadow-lg"
        style={{ backgroundColor: fundo ? (tint ?? cor) : cor }}
      >
        {fundo ? (
          // Decorativa (aria-hidden acima). Mesmo recurso da página pública: a imagem cobre o celular.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fundo} alt="" className="absolute inset-0 size-full object-cover" />
        ) : null}
        <div className="camada-banner absolute inset-0" />
        <div className="relative flex h-full flex-col items-center px-4 pt-8 text-center text-white">
          <span
            className="grid size-14 place-items-center rounded-full border-2 border-white text-lg font-semibold"
            style={{ backgroundColor: cor }}
          >
            {inicial}
          </span>
          <p className="mt-3 line-clamp-2 text-sm font-bold leading-tight">{nome.trim() || "Seu negócio"}</p>
          {bio.trim() && <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-white/90">{bio}</p>}
          <div className="mt-auto mb-6 flex w-full flex-col gap-2">
            <span className="flex h-9 items-center justify-center rounded-full text-xs font-semibold text-white shadow-sm" style={{ backgroundColor: cor }}>
              Escolher serviço
            </span>
            <span className="flex h-9 items-center justify-center rounded-full bg-white/92 text-xs font-semibold text-zinc-900 shadow-sm">
              WhatsApp
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Cor de destaque (hex) do valor salvo. Valor fora da paleta cai no azul, como na página pública. */
export function corDeDestaque(valor: string): string {
  const chave: AccentColor = (ACCENT_COLORS as readonly string[]).includes(valor) ? (valor as AccentColor) : "blue";
  return ACCENT_HEX[chave];
}

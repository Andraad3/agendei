/**
 * Fundo da página pública com o banner (E4). Um div fixo cobre a tela inteira (sem
 * `background-attachment: fixed`, que quebra no iOS). A cor média é o placeholder enquanto a foto
 * carrega; por cima fica a camada escura que garante o contraste do texto branco.
 */
export function FundoBanner({ url, tint }: { url: string; tint: string | null }) {
  return (
    <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden" style={{ backgroundColor: tint ?? undefined }}>
      {/* A foto já vem processada (WebP de até 2000 px), então entra sem o otimizador do next/image. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" fetchPriority="high" decoding="async" className="size-full object-cover" />
      <div className="camada-banner absolute inset-0" />
    </div>
  );
}

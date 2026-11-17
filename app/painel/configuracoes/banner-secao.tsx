"use client";

import { useState } from "react";
import { Card, PhotoUpload } from "@/components/ui";
import { enviarBannerDoNegocio, removerBannerDoNegocio } from "./banner-actions";
import { PreviaBanner } from "./previa-banner";

const ROTULOS_BANNER = {
  trocar: "Trocar imagem",
  salvar: "Salvar banner",
  remover: "Remover banner",
  confirmarRemocao: "Confirmar remoção",
};

/**
 * Seção "Banner de fundo" das Configurações (E4): envio e remoção pelo mesmo componente das fotos
 * (E2), e a prévia ao vivo. Nome, bio e cor de destaque vêm do formulário ao lado, então a prévia
 * muda antes de salvar. A imagem escolhida agora aparece na prévia pela URL local.
 */
export function BannerSecao({
  nome,
  bio,
  destaque,
  slug,
  bannerUrl,
  tint,
}: {
  nome: string;
  bio: string;
  destaque: string;
  slug: string;
  /** URL do banner salvo, ou null se o negócio não tem banner. */
  bannerUrl: string | null;
  /** Cor média do banner salvo (placeholder enquanto a imagem carrega). */
  tint: string | null;
}) {
  // setState tem identidade estável: o PhotoUpload pode usá-lo direto numa dependência de efeito.
  const [previaLocal, setPreviaLocal] = useState<string | null>(null);
  const fundo = previaLocal ?? bannerUrl;
  const temBanner = fundo !== null;

  return (
    <Card className="flex w-full max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <PhotoUpload
            nome={nome}
            colorKey={slug}
            fotoUrl={bannerUrl}
            enviar={enviarBannerDoNegocio}
            remover={removerBannerDoNegocio}
            titulo="Banner de fundo"
            formato="banner"
            campo="banner"
            dica="JPG, PNG ou WebP, até 5 MB. A imagem inteira aparece, sem recorte, em até 2000 px."
            rotulos={ROTULOS_BANNER}
            altPrevia="Prévia do novo banner"
            confirmarRemocao
            aoMudarPrevia={setPreviaLocal}
          />
          <p className="text-xs text-muted">
            Use uma foto do ambiente ou de um trabalho. Ela fica atrás de todos os botões da página pública.
          </p>
        </div>

        <div className="flex flex-col items-center gap-2">
          <PreviaBanner fundo={fundo} tint={tint} nome={nome} bio={bio} destaque={destaque} />
          <p className="max-w-[220px] text-center text-xs text-muted">
            Prévia: {temBanner ? "fundo com a sua imagem" : "fundo na cor de destaque"}, o nome “{nome.trim() || "seu negócio"}”
            {bio.trim() ? " e a bio" : ""} e dois botões. Muda antes de salvar.
          </p>
        </div>
      </div>
    </Card>
  );
}

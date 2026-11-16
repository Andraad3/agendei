"use client";

import Image from "next/image";
import { useState, type CSSProperties, type ReactNode } from "react";

/**
 * Foto que cai para `fallback` (as iniciais) se a imagem não carrega. A foto já vem processada
 * (WebP 512×512), então vai sem o otimizador do next/image.
 *
 * O estado guarda a URL que falhou: se a URL muda (nova foto), a falha antiga não vale mais.
 */
export function FotoComFallback({
  src,
  alt,
  tamanho,
  className,
  style,
  fallback,
}: {
  src: string;
  /** Texto alternativo; vazio quando a foto é decorativa (o nome já aparece ao lado). */
  alt: string;
  tamanho: number;
  className?: string;
  style?: CSSProperties;
  fallback: ReactNode;
}) {
  const [urlComFalha, setUrlComFalha] = useState<string | null>(null);
  if (urlComFalha === src) return <>{fallback}</>;
  return (
    <Image
      src={src}
      alt={alt}
      width={tamanho}
      height={tamanho}
      unoptimized
      className={className}
      style={style}
      onError={() => setUrlComFalha(src)}
    />
  );
}

import { notFound } from "next/navigation";

/**
 * Rotas inexistentes com mais de um segmento (ex.: /a/b/c). Estático e sem parâmetros, então o
 * notFound() sai com status 404 no pré-render. Um segmento só é tratado pelo proxy (ver proxy.ts).
 */
export default function RotaInexistente() {
  notFound();
}

import "server-only";
import type { FotoDaGaleria } from "@/components/booking/galeria-servico";
import { agruparFotosPorServico, type FotoPublica } from "@/lib/fotos/galeria";
import { urlDaFoto } from "@/lib/fotos/url";

/** Fotos dos serviços já com a URL do armazenamento, agrupadas por id do serviço (ordem de exibição). */
export function fotosParaGaleria(fotos: FotoPublica[]): Record<string, FotoDaGaleria[]> {
  const saida: Record<string, FotoDaGaleria[]> = {};
  for (const [servicoId, lista] of agruparFotosPorServico(fotos)) {
    saida[servicoId] = lista.map((foto) => ({
      id: foto.id,
      url: urlDaFoto(foto.key) ?? "",
      alt: foto.alt,
      width: foto.width,
      height: foto.height,
    }));
  }
  return saida;
}

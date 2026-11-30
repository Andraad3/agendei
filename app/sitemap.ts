import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { montarSitemap, origemDoSite } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // APP_URL só existe em tempo de execução (a imagem Docker não a recebe no build): lê por requisição.
  await connection();
  return montarSitemap(origemDoSite(), new Date());
}

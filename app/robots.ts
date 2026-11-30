import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { montarRobots, origemDoSite } from "@/lib/seo";

export default async function robots(): Promise<MetadataRoute.Robots> {
  // Mesmo motivo do sitemap: o endereço do sitemap depende de APP_URL em tempo de execução.
  await connection();
  return montarRobots(origemDoSite());
}

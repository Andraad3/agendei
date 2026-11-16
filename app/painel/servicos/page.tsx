import { Suspense } from "react";
import { requireNegocio } from "../_lib/guards";
import { listarServicos } from "@/lib/painel/servicos";
import { listarFotosDoNegocio } from "@/lib/painel/fotos-servico";
import { urlDaFoto } from "@/lib/fotos/url";
import type { FotoDoPainel } from "./fotos-servico";
import { ServiceList } from "./service-list";

export default function ServicosPage() {
  return (
    <Suspense fallback={null}>
      <ServicosList />
    </Suspense>
  );
}

async function ServicosList() {
  const { userId, business } = await requireNegocio();
  const [data, fotos] = await Promise.all([
    listarServicos(userId, business.id),
    listarFotosDoNegocio(userId, business.id),
  ]);

  // Agrupa por serviço, já na ordem de exibição (listarFotosDoNegocio ordena por posição).
  const fotosPorServico: Record<string, FotoDoPainel[]> = {};
  for (const foto of fotos) {
    const url = urlDaFoto(foto.key) ?? "";
    (fotosPorServico[foto.service_id] ??= []).push({
      id: foto.id,
      alt: foto.alt,
      position: foto.position,
      width: foto.width,
      height: foto.height,
      url,
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <ServiceList data={data} fotos={fotosPorServico} />
    </div>
  );
}

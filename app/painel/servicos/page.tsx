import { Suspense } from "react";
import { requireNegocio } from "../_lib/guards";
import { listarServicos } from "@/lib/painel/servicos";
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
  const data = await listarServicos(userId, business.id);

  return (
    <div className="flex flex-col gap-6">
      <ServiceList data={data} />
    </div>
  );
}

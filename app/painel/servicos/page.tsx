import { Suspense } from "react";
import { requireNegocio } from "../_lib/guards";
import { formatCentsForInput } from "@/lib/validation/services";
import { listarServicos } from "@/lib/painel/servicos";
import { ServiceForm } from "./service-form";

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
    <div className="flex flex-col gap-8">
      <section>
        <h1 className="text-xl font-semibold tracking-tight">Serviços</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Serviços inativos somem da página de reserva, mas continuam no histórico.
        </p>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold">Novo serviço</h2>
        <ServiceForm />
      </section>

      <section className="flex flex-col gap-3">
        {data.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhum serviço cadastrado ainda.</p>
        ) : null}
        {data.map((service) => (
          <div key={service.id} className="rounded-xl border border-zinc-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2 text-sm text-zinc-500">
              <span>{service.active ? "Ativo" : "Inativo"}</span>
              <span>
                {service.duration_minutes} min · R$ {formatCentsForInput(service.price_cents)}
              </span>
            </div>
            <ServiceForm
              service={{
                id: service.id,
                name: service.name,
                durationMinutes: service.duration_minutes,
                priceInput: formatCentsForInput(service.price_cents),
                active: service.active,
              }}
            />
          </div>
        ))}
      </section>
    </div>
  );
}

import { Suspense } from "react";
import { requireNegocio } from "../_lib/guards";
import { listarProfissionaisEVinculos } from "@/lib/painel/profissionais";
import { StaffForm } from "./staff-form";

export default function ProfissionaisPage() {
  return (
    <Suspense fallback={null}>
      <ProfissionaisList />
    </Suspense>
  );
}

async function ProfissionaisList() {
  const { userId, business } = await requireNegocio();
  const { staff: staffList, services, vinculos } = await listarProfissionaisEVinculos(userId, business.id);

  const serviceIdsByStaff = new Map<string, string[]>();
  for (const link of vinculos) {
    const list = serviceIdsByStaff.get(link.staff_id) ?? [];
    list.push(link.service_id);
    serviceIdsByStaff.set(link.staff_id, list);
  }

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h1 className="text-xl font-semibold tracking-tight">Profissionais</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Cada profissional tem seus próprios horários (em Horários) e bloqueios (em Bloqueios).
        </p>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold">Novo profissional</h2>
        <StaffForm services={services} />
      </section>

      <section className="flex flex-col gap-3">
        {staffList.length === 0 ? <p className="text-sm text-zinc-500">Nenhum profissional cadastrado ainda.</p> : null}
        {staffList.map((staff) => (
          <div key={staff.id} className="rounded-xl border border-zinc-200 bg-white p-4">
            <div className="mb-3 text-sm text-zinc-500">{staff.active ? "Ativo" : "Inativo"}</div>
            <StaffForm
              staff={{
                id: staff.id,
                name: staff.name,
                email: staff.email,
                active: staff.active,
                serviceIds: serviceIdsByStaff.get(staff.id) ?? [],
              }}
              services={services}
            />
          </div>
        ))}
      </section>
    </div>
  );
}

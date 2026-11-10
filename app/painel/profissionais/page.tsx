import { Suspense } from "react";
import { requireBusiness } from "../_lib/guards";
import { createClient } from "@/lib/supabase/server";
import { StaffForm } from "./staff-form";

export default function ProfissionaisPage() {
  return (
    <Suspense fallback={null}>
      <ProfissionaisList />
    </Suspense>
  );
}

async function ProfissionaisList() {
  const business = await requireBusiness();
  const supabase = await createClient();

  const [staffRes, servicesRes, linksRes] = await Promise.all([
    supabase.from("staff").select("id, name, email, active").eq("business_id", business.id).order("name"),
    supabase.from("services").select("id, name, active").eq("business_id", business.id).order("name"),
    supabase.from("staff_services").select("staff_id, service_id"),
  ]);
  for (const res of [staffRes, servicesRes, linksRes]) {
    if (res.error) throw new Error(`Falha ao carregar profissionais: ${res.error.message}`);
  }

  const services = servicesRes.data ?? [];
  const staffList = staffRes.data ?? [];
  const serviceIdsByStaff = new Map<string, string[]>();
  for (const link of linksRes.data ?? []) {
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

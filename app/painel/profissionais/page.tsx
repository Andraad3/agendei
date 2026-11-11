import { Suspense } from "react";
import { requireNegocio } from "../_lib/guards";
import { listarProfissionaisEVinculos } from "@/lib/painel/profissionais";
import { StaffList } from "./staff-list";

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

  return <StaffList staffList={staffList} services={services} serviceIdsByStaff={Object.fromEntries(serviceIdsByStaff)}/>;
}

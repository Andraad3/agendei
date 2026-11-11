import { Suspense } from "react";
import { StaffPicker } from "@/components/painel/staff-picker";
import { requireNegocio } from "../_lib/guards";
import { listarStaff } from "@/lib/painel/profissionais";
import { listarHorarios } from "@/lib/painel/horarios";
import { HoursEditor } from "./hours-editor";

export default function HorariosPage({
  searchParams,
}: {
  searchParams: Promise<{ staff?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <HorariosContent searchParams={searchParams} />
    </Suspense>
  );
}

async function HorariosContent({ searchParams }: { searchParams: Promise<{ staff?: string }> }) {
  const { userId, business } = await requireNegocio();
  const { staff: requested } = await searchParams;

  const staffList = await listarStaff(userId, business.id);

  if (staffList.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold tracking-tight">Horários</h1>
        <p className="text-sm text-zinc-600">Cadastre um profissional antes de definir horários.</p>
      </div>
    );
  }

  const selected = staffList.find((s) => s.id === requested) ?? staffList[0];

  const hours = await listarHorarios(userId, selected.id);

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h1 className="text-xl font-semibold tracking-tight">Horários de funcionamento</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Horário de {selected.name}, em hora local ({business.timezone.replace(/_/g, " ")}). Pode
          ter mais de uma faixa por dia; as faixas não podem se sobrepor.
        </p>
      </section>
      <StaffPicker basePath="/painel/horarios" staff={staffList} selectedId={selected.id} />
      <HoursEditor
        key={selected.id}
        staffId={selected.id}
        initial={hours.map((h) => ({
          weekday: h.weekday,
          start: h.start_time,
          end: h.end_time,
        }))}
      />
    </div>
  );
}

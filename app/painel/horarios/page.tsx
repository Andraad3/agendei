import { Suspense } from "react";
import { StaffPicker } from "@/components/painel/staff-picker";
import { requireBusiness } from "../_lib/guards";
import { createClient } from "@/lib/supabase/server";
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
  const business = await requireBusiness();
  const { staff: requested } = await searchParams;
  const supabase = await createClient();

  const { data: staffList, error } = await supabase
    .from("staff")
    .select("id, name, active")
    .eq("business_id", business.id)
    .order("name");
  if (error) throw new Error(`Falha ao carregar profissionais: ${error.message}`);

  if (staffList.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold tracking-tight">Horários</h1>
        <p className="text-sm text-zinc-600">Cadastre um profissional antes de definir horários.</p>
      </div>
    );
  }

  const selected = staffList.find((s) => s.id === requested) ?? staffList[0];

  const { data: hours, error: hoursError } = await supabase
    .from("working_hours")
    .select("weekday, start_time, end_time")
    .eq("staff_id", selected.id)
    .order("weekday")
    .order("start_time");
  if (hoursError) throw new Error(`Falha ao carregar horários: ${hoursError.message}`);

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
        initial={(hours ?? []).map((h) => ({
          weekday: h.weekday,
          start: h.start_time,
          end: h.end_time,
        }))}
      />
    </div>
  );
}

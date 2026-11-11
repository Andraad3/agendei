import { Suspense } from "react";
import { StaffPicker } from "@/components/painel/staff-picker";
import { requireNegocio } from "../_lib/guards";
import { listarStaff } from "@/lib/painel/profissionais";
import { listarHorarios } from "@/lib/painel/horarios";
import { HoursEditor } from "./hours-editor";
import { Card, PageHeader } from "@/components/ui";
import { Clock3 } from "lucide-react";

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
        <PageHeader title="Horários" eyebrow="Negócio" tone="orange" icon={Clock3} description="Cadastre um profissional antes de definir horários." />
      </div>
    );
  }

  const selected = staffList.find((s) => s.id === requested) ?? staffList[0];

  const hours = await listarHorarios(userId, selected.id);

  return (
    <div className="flex flex-col gap-6">
      <section>
        <PageHeader title="Horários de funcionamento" eyebrow="Negócio" tone="orange" icon={Clock3} description={`Horário de ${selected.name}, em hora local (${business.timezone.replace(/_/g, " ")}). Pode ter mais de uma faixa por dia; as faixas não podem se sobrepor.`} />
      </section>
      <StaffPicker basePath="/painel/horarios" staff={staffList} selectedId={selected.id} />
      <Card><HoursEditor
        key={selected.id}
        staffId={selected.id}
        initial={hours.map((h) => ({
          weekday: h.weekday,
          start: h.start_time,
          end: h.end_time,
        }))}
      /></Card>
    </div>
  );
}

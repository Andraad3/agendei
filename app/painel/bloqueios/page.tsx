import { Suspense } from "react";
import { StaffPicker } from "@/components/painel/staff-picker";
import { requireNegocio } from "../_lib/guards";
import { listarStaff } from "@/lib/painel/profissionais";
import { listarBloqueios } from "@/lib/painel/bloqueios";
import { parseTstzRange, utcToZonedParts } from "@/lib/agenda";
import { DeleteTimeOffButton, TimeOffForm } from "./time-off-form";

export default function BloqueiosPage({
  searchParams,
}: {
  searchParams: Promise<{ staff?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <BloqueiosContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BloqueiosContent({ searchParams }: { searchParams: Promise<{ staff?: string }> }) {
  const { userId, business } = await requireNegocio();
  const { staff: requested } = await searchParams;

  const staffList = await listarStaff(userId, business.id);

  if (staffList.length === 0) {
    return <p className="text-sm text-zinc-600">Cadastre um profissional antes de criar bloqueios.</p>;
  }

  const selected = staffList.find((s) => s.id === requested) ?? staffList[0];

  const rows = await listarBloqueios(userId, selected.id);

  const timeOffs = rows
    .map((row) => ({ id: row.id, range: parseTstzRange(String(row.period)) }))
    .filter((item): item is { id: string; range: { start: Date; end: Date } } => item.range !== null)
    .sort((a, b) => b.range.start.getTime() - a.range.start.getTime());

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h1 className="text-xl font-semibold tracking-tight">Bloqueios</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Folgas, almoço e férias de {selected.name}. Datas e horas no fuso do negócio (
          {business.timezone.replace(/_/g, " ")}).
        </p>
      </section>
      <StaffPicker basePath="/painel/bloqueios" staff={staffList} selectedId={selected.id} />

      <section className="rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold">Novo bloqueio</h2>
        <TimeOffForm key={selected.id} staffId={selected.id} />
      </section>

      <section className="flex flex-col gap-2">
        {timeOffs.length === 0 ? <p className="text-sm text-zinc-500">Nenhum bloqueio.</p> : null}
        {timeOffs.map(({ id, range }) => {
          const from = utcToZonedParts(range.start, business.timezone);
          const to = utcToZonedParts(range.end, business.timezone);
          return (
            <div key={id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4">
              <div className="text-sm">
                <p className="font-medium">
                  {from.date.split("-").reverse().join("/")} {from.time}
                  {" – "}
                  {to.date === from.date ? to.time : `${to.date.split("-").reverse().join("/")} ${to.time}`}
                </p>
              </div>
              <DeleteTimeOffButton id={id} />
            </div>
          );
        })}
      </section>
    </div>
  );
}

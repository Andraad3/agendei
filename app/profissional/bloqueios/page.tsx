import { Suspense } from "react";
import { Card, Lozenge, PageHeader } from "@/components/ui";
import { CalendarOff } from "lucide-react";
import { parseTstzRange, utcToZonedParts } from "@/lib/agenda";
import { listarBloqueiosDoProfissional } from "@/lib/profissional/bloqueios";
import { requireStaff } from "../_lib/guards";
import { NovoBloqueioForm, RemoverBloqueioButton } from "./time-off-form";

export default function MeusBloqueiosPage() {
  return (
    <Suspense fallback={null}>
      <MeusBloqueios />
    </Suspense>
  );
}

async function MeusBloqueios() {
  const { userId, vinculo } = await requireStaff();
  const linhas = await listarBloqueiosDoProfissional(userId);

  const bloqueios = linhas
    .map((linha) => ({ id: linha.id, range: parseTstzRange(String(linha.period)) }))
    .filter((item): item is { id: string; range: { start: Date; end: Date } } => item.range !== null)
    .sort((a, b) => b.range.start.getTime() - a.range.start.getTime());

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Meus bloqueios"
        eyebrow="Planejamento"
        tone="red"
        icon={CalendarOff}
        description={`Folgas, almoço e férias. Datas e horas no fuso do negócio (${vinculo.timezone.replace(/_/g, " ")}).`}
      />

      <Card>
        <h2 className="mb-3 text-sm font-semibold">Novo bloqueio</h2>
        <NovoBloqueioForm />
      </Card>

      <section className="flex flex-col gap-2" aria-label="Meus bloqueios">
        {bloqueios.length === 0 ? <p className="text-sm text-zinc-500">Nenhum bloqueio.</p> : null}
        {bloqueios.map(({ id, range }) => {
          const de = utcToZonedParts(range.start, vinculo.timezone);
          const ate = utcToZonedParts(range.end, vinculo.timezone);
          return (
            <div
              key={id}
              className="flex items-center justify-between gap-3 rounded-lg border border-red-mid bg-red-soft/40 p-4 hover:bg-red-soft"
            >
              <div className="text-sm">
                <p className="font-medium">
                  {de.date.split("-").reverse().join("/")} {de.time}
                  {" – "}
                  {ate.date === de.date ? ate.time : `${ate.date.split("-").reverse().join("/")} ${ate.time}`}
                </p>
                <Lozenge tone="warning">Bloqueio</Lozenge>
              </div>
              <RemoverBloqueioButton id={id} />
            </div>
          );
        })}
      </section>
    </div>
  );
}

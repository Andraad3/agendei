import { Suspense } from "react";
import { Card, PageHeader } from "@/components/ui";
import { Clock3 } from "lucide-react";
import { listarHorariosDoProfissional } from "@/lib/profissional/horarios";
import { requireStaff } from "../_lib/guards";

/** Ordem da semana começando na segunda, como o horário de funcionamento é pensado. */
const DIAS = [
  { weekday: 1, nome: "Segunda-feira" },
  { weekday: 2, nome: "Terça-feira" },
  { weekday: 3, nome: "Quarta-feira" },
  { weekday: 4, nome: "Quinta-feira" },
  { weekday: 5, nome: "Sexta-feira" },
  { weekday: 6, nome: "Sábado" },
  { weekday: 0, nome: "Domingo" },
];

export default function MeusHorariosPage() {
  return (
    <Suspense fallback={null}>
      <MeusHorarios />
    </Suspense>
  );
}

async function MeusHorarios() {
  const { userId } = await requireStaff();
  const faixas = await listarHorariosDoProfissional(userId);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Meus horários"
        eyebrow="Rotina"
        tone="orange"
        icon={Clock3}
        description="Fale com o dono para mudar seus horários."
      />
      <Card>
        <ul aria-label="Horário semanal" className="divide-y divide-border">
          {DIAS.map(({ weekday, nome }) => {
            const doDia = faixas.filter((faixa) => faixa.weekday === weekday);
            return (
              <li key={weekday} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span className="font-medium">{nome}</span>
                {doDia.length === 0 ? (
                  <span className="text-muted">Sem atendimento</span>
                ) : (
                  <span className="text-text">
                    {doDia.map((faixa) => `${faixa.start_time.slice(0, 5)} – ${faixa.end_time.slice(0, 5)}`).join(", ")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

import type { CSSProperties } from "react";
import { Avatar, Badge, colorsForOrderedKeys } from "@/components/ui";
import { buildWeekGrid, type AgendaBooking } from "@/lib/agenda";
import {
  bloqueiosDoDia, distribuirSobreposicoes, expedienteDoDia, horaDaGrade,
  minutoLocal, projetorDoDia, type CalendarioDaAgenda, type Faixa,
} from "@/lib/agenda-grade";
import type { AgendaViewMode } from "./agenda-view";
import "./agenda-grade.css";

export type PessoaDaAgenda = { id: string; name: string; photo: string | null };

type GradeProps = {
  mode: AgendaViewMode;
  date: string;
  today: string;
  horaAtual: string;
  timezone: string;
  equipe: PessoaDaAgenda[];
  calendario: CalendarioDaAgenda;
  bookings: AgendaBooking[];
  pessoaMovel: string;
  freshIds: ReadonlySet<string>;
  mostrarProfissional: boolean;
  onSelect: (id: string) => void;
};

export function AgendaGrade({
  mode, date, today, horaAtual, timezone, equipe, calendario, bookings,
  pessoaMovel, freshIds, mostrarProfissional, onSelect,
}: GradeProps) {
  const semana = mode === "semana";
  const cores = colorsForOrderedKeys(equipe.map(({ id }) => id));
  const descritores = semana
    ? buildWeekGrid(date).map((day) => ({
      key: day.date, date: day.date, label: day.weekdayLabel, numero: day.dayOfMonth, pessoa: undefined,
    }))
    : equipe.map((pessoa) => ({ key: pessoa.id, date, label: pessoa.name, numero: undefined, pessoa }));

  const colunas = descritores.map((coluna) => {
    const ids = coluna.pessoa ? [coluna.pessoa.id] : equipe.map(({ id }) => id);
    const projetar = projetorDoDia(coluna.date, timezone);
    return {
      ...coluna,
      expediente: expedienteDoDia(calendario, ids, coluna.date),
      bloqueios: bloqueiosDoDia(calendario, ids, projetar),
      reservas: bookings.flatMap((booking) => {
        if (!ids.includes(booking.staffId)) return [];
        const posicao = projetar(new Date(booking.start), new Date(booking.end));
        return posicao ? [{ ...posicao, booking }] : [];
      }),
    };
  });
  const minutoAtual = minutoLocal(horaAtual);
  const visiveis = colunas.flatMap(({ expediente, reservas }) => [...expediente, ...reservas]);
  const inicio = visiveis.length ? Math.floor(Math.min(...visiveis.map((f) => f.start)) / 60) * 60 : 540;
  const fim = visiveis.length ? Math.min(1440, Math.max(inicio + 180, Math.ceil(Math.max(...visiveis.map((f) => f.end)) / 60) * 60)) : 1080;
  const horas = Array.from({ length: (fim - inicio) / 60 }, (_, i) => inicio + i * 60);
  const posicao = (faixa: Faixa) => ({
    "--inicio": Math.max(0, faixa.start - inicio),
    "--duracao": Math.min(fim, faixa.end) - Math.max(inicio, faixa.start),
  }) as CSSProperties;
  // O selo "Agora" fica na coluna dos horários; a linha atravessa só as colunas do dia de hoje.
  const agoraNaGrade = minutoAtual >= inicio && minutoAtual < fim && colunas.some((coluna) => coluna.date === today);

  return (
    <div className="min-w-0">
      <div className="agenda-grade-viewport">
        <div className={`agenda-grade ${semana ? "agenda-grade-semana" : ""}`}
          style={{ "--colunas": colunas.length, "--minutos": fim - inicio } as CSSProperties}>
          <div aria-hidden>
            <span className="agenda-grade-cabecalho" />
            <div className="agenda-grade-corpo">
              {horas.map((hora) => <span key={hora} className="agenda-grade-hora" style={{ "--inicio": hora - inicio } as CSSProperties}>{horaDaGrade(hora)}</span>)}
              {agoraNaGrade && (
                <time className="agenda-grade-agora-rotulo" style={{ "--inicio": minutoAtual - inicio } as CSSProperties}>{horaAtual}</time>
              )}
            </div>
          </div>
          <div role="list" aria-label="Reservas" className="contents">
            {colunas.map((coluna) => {
              const foco = semana ? coluna.date === date : coluna.key === pessoaMovel;
              const agora = coluna.date === today && minutoAtual >= inicio && minutoAtual < fim;
              // Reserva espaço para o alvo de 44px quando a duração equivale a menos de 22 min.
              const reservas = distribuirSobreposicoes(coluna.reservas, 22);
              return (
                <div key={coluna.key} role="presentation" className={`min-w-0 border-l border-border ${foco ? "" : "agenda-grade-somente-desktop"}`}>
                  <div className={`agenda-grade-cabecalho ${semana && coluna.date === today ? "bg-selected" : "bg-surface"}`}>
                    {coluna.pessoa && mostrarProfissional && (
                      <Avatar size="sm" name={coluna.label} src={coluna.pessoa.photo} colorKey={cores.get(coluna.key) ?? coluna.key} decorative />
                    )}
                    <span className="min-w-0 font-medium capitalize">
                      {semana ? <><span className="text-muted">{coluna.label}</span> <span className="font-semibold tabular-nums">{coluna.numero}</span></>
                        : mostrarProfissional ? coluna.label : "Minha agenda"}
                    </span>
                  </div>
                  <div className="agenda-grade-corpo">
                    {coluna.expediente.map((faixa) => (
                      <div key={faixa.start} aria-hidden className="agenda-grade-faixa bg-surface" style={posicao(faixa)} />
                    ))}
                    {coluna.expediente.slice(1).map((faixa, index) => {
                      const anterior = coluna.expediente[index];
                      const intervalo = anterior.end < 15 * 60 && faixa.start > 11 * 60 ? "Almoço" : "Intervalo";
                      return <div key={faixa.start} className="agenda-grade-faixa agenda-grade-intervalo" style={posicao({ start: anterior.end, end: faixa.start })}>{intervalo}</div>;
                    })}
                    {coluna.bloqueios.filter((faixa) => faixa.end > inicio && faixa.start < fim).map((faixa) => (
                      <div key={faixa.id} className="agenda-grade-faixa agenda-grade-bloqueio" style={posicao(faixa)}>
                        Bloqueio{semana && mostrarProfissional ? ` · ${equipe.find((pessoa) => pessoa.id === faixa.staffId)?.name}` : ""}
                      </div>
                    ))}
                    <div className="agenda-grade-linhas" aria-hidden />
                    {!reservas.length && <p className="relative p-3 text-sm text-muted">{coluna.expediente.length ? "Sem reservas" : "Sem expediente"}</p>}
                    {reservas.map(({ booking, start, end, pista, pistas }) => (
                      <div key={booking.id} role="listitem" className="agenda-grade-reserva" style={{
                        ...posicao({ start, end }),
                        "--pista": pista,
                        "--pistas": pistas,
                        "--cor-reserva": `var(--cor-pessoa-${cores.get(booking.staffId) ?? "blue"})`,
                      } as CSSProperties}>
                        <button type="button" aria-haspopup="dialog" onClick={() => onSelect(booking.id)}
                          title={`${horaDaGrade(start)} a ${horaDaGrade(end)} · ${booking.customerName} · ${booking.serviceName}`}
                          className="agenda-grade-evento" data-fresh={freshIds.has(booking.id) || undefined}
                          data-status={booking.status}>
                          <span className="agenda-grade-horario">{horaDaGrade(start)}<span className="sr-only"> a {horaDaGrade(end)}</span></span>
                          <span className="agenda-grade-cliente">{booking.customerName}</span>
                          <span className="agenda-grade-servico">{booking.serviceName}</span>
                          <span className="sr-only">{estado(booking.status)}{semana && mostrarProfissional ? `, ${booking.staffName}` : ""}</span>
                        </button>
                      </div>
                    ))}
                    {agora && (
                      <div className="agenda-grade-agora" style={{ "--inicio": minutoAtual - inicio } as CSSProperties}>
                        <span className="sr-only">Agora {horaAtual}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <ul aria-label="Legenda da agenda" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li className="flex items-center gap-1.5"><i aria-hidden className="size-3 rounded-xs border border-border bg-surface" /> Expediente</li>
        <li className="flex items-center gap-1.5"><i aria-hidden className="size-3 rounded-xs border border-border agenda-grade-intervalo" /> Intervalo</li>
        <li className="flex items-center gap-1.5"><i aria-hidden className="size-3 rounded-xs border border-border agenda-grade-bloqueio" /> Bloqueio</li>
        {semana && mostrarProfissional && equipe.map(({ id, name }) => (
          <li key={id} className="flex items-center gap-1.5">
            <i aria-hidden className="size-2 rounded-full" style={{ backgroundColor: `var(--cor-pessoa-${cores.get(id)})` }} /> {name}
          </li>
        ))}
      </ul>
    </div>
  );
}

function estado(status: string) {
  if (status === "no_show") return "FALTOU";
  if (status === "completed") return "Concluída";
  return "Confirmada";
}

export function EstadoDaReserva({ status }: { status: string }) {
  return <Badge tone={status === "no_show" ? "danger" : status === "completed" ? "neutral" : "success"}>{estado(status)}</Badge>;
}

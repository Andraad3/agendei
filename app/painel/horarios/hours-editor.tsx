"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/painel/form-message";
import { inputClass, secondaryButtonClass } from "@/components/painel/field";
import { SubmitButton } from "@/components/painel/submit-button";
import { idleState, type ActionState } from "@/lib/validation/common";
import { saveWorkingHours } from "./actions";

type Range = { key: number; start: string; end: string };
type InitialRange = { weekday: number; start: string; end: string };

const DAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** "09:00:00" (vindo do banco) -> "09:00" para o input type="time". */
function trimSeconds(value: string) {
  return value.slice(0, 5);
}

export function HoursEditor({
  staffId,
  initial,
}: {
  staffId: string;
  initial: InitialRange[];
}) {
  const [state, action] = useActionState<ActionState, FormData>(saveWorkingHours, idleState);
  const [nextKey, setNextKey] = useState(1000);
  const [ranges, setRanges] = useState<(Range & { weekday: number })[]>(() =>
    initial.map((range, index) => ({
      key: index,
      weekday: range.weekday,
      start: trimSeconds(range.start),
      end: trimSeconds(range.end),
    })),
  );

  const payload = JSON.stringify(
    ranges.map(({ weekday, start, end }) => ({ weekday, start, end })),
  );

  function update(key: number, patch: Partial<Range>) {
    setRanges((current) => current.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function add(weekday: number) {
    setRanges((current) => [...current, { key: nextKey, weekday, start: "09:00", end: "18:00" }]);
    setNextKey((k) => k + 1);
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="staffId" value={staffId} />
      <input type="hidden" name="hours" value={payload} />

      {DAYS.map((label, weekday) => {
        const dayRanges = ranges.filter((r) => r.weekday === weekday);
        return (
          <fieldset key={weekday} className="rounded-xl border border-zinc-200 bg-white p-4">
            <legend className="px-1 text-sm font-semibold">{label}</legend>
            {dayRanges.length === 0 ? <p className="text-sm text-zinc-500">Não atende</p> : null}
            <div className="flex flex-col gap-2">
              {dayRanges.map((range) => (
                <div key={range.key} className="flex flex-wrap items-center gap-2">
                  <input
                    type="time"
                    aria-label={`${label}: início`}
                    value={range.start}
                    onChange={(event) => update(range.key, { start: event.target.value })}
                    className={`${inputClass} w-auto`}
                  />
                  <span className="text-sm text-zinc-500">até</span>
                  <input
                    type="time"
                    aria-label={`${label}: fim`}
                    value={range.end}
                    onChange={(event) => update(range.key, { end: event.target.value })}
                    className={`${inputClass} w-auto`}
                  />
                  <button
                    type="button"
                    onClick={() => setRanges((current) => current.filter((r) => r.key !== range.key))}
                    className="text-sm text-red-700 hover:underline"
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => add(weekday)} className={`${secondaryButtonClass} mt-3`}>
              + Adicionar faixa
            </button>
          </fieldset>
        );
      })}

      <FormMessage state={state} />
      <div className="sticky bottom-0 bg-zinc-50 py-2">
        <SubmitButton>Salvar horários</SubmitButton>
      </div>
    </form>
  );
}

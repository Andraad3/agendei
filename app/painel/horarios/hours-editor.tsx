"use client";

import { useActionState, useState } from "react";
import { idleState, type ActionState } from "@/lib/validation/common";
import { saveWorkingHours } from "./actions";
import { Trash2 } from "lucide-react";
import { Button, FormMessage, Input, SubmitButton } from "@/components/ui";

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
          <fieldset key={weekday} className="grid grid-cols-[100px_minmax(0,1fr)] items-start gap-4 border-b border-border py-4 last:border-0">
            <legend className="sr-only">{label}</legend>
            <span className="pt-2 text-sm font-semibold">{label}</span>
            <div>
            {dayRanges.length === 0 ? <p className="py-2 text-sm text-subtle">Não atende</p> : null}
            <div className="flex flex-col gap-2">
              {dayRanges.map((range) => (
                <div key={range.key} className="flex flex-wrap items-center gap-2">
                  <Input
                    type="time"
                    aria-label={`${label}: início`}
                    value={range.start}
                    onChange={(event) => update(range.key, { start: event.target.value })}
                    fullWidth={false}
                    className="w-36 max-w-full shrink-0"
                  />
                  <span className="text-sm text-muted">até</span>
                  <Input
                    type="time"
                    aria-label={`${label}: fim`}
                    value={range.end}
                    onChange={(event) => update(range.key, { end: event.target.value })}
                    fullWidth={false}
                    className="w-36 max-w-full shrink-0"
                  />
                  <Button
                    type="button"
                    variant="subtle"
                    size="icon"
                    onClick={() => setRanges((current) => current.filter((r) => r.key !== range.key))}
                    aria-label={`${label}: remover faixa`}
                    className="shrink-0 hover:text-danger"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
            <Button type="button" variant="link" onClick={() => add(weekday)} className="mt-2">
              + Adicionar faixa
            </Button>
            </div>
          </fieldset>
        );
      })}

      <FormMessage state={state} />
      <div className="sticky bottom-0 bg-page py-2">
        <SubmitButton>Salvar horários</SubmitButton>
      </div>
    </form>
  );
}

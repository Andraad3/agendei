"use client";

import Link from "next/link";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

export function ConfirmarRemarcacao({ voltar }: { voltar: string }) {
  const { pending } = useFormStatus();
  return (
    <div className="sticky bottom-0 z-10 mt-auto grid gap-1 rounded-t-lg bg-[var(--negocio-profundo)] p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <Button type="submit" variant="ticket" loading={pending} className="w-full">
        {pending ? "Remarcando…" : "Confirmar nova data"}
      </Button>
      <Link href={voltar} className="flex min-h-11 items-center justify-center text-sm font-semibold underline">
        Escolher outro horário
      </Link>
    </div>
  );
}

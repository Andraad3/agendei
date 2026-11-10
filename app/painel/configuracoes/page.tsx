import { Suspense } from "react";
import { listTimeZones } from "@/lib/validation/common";
import { requireBusiness } from "../_lib/guards";
import { SettingsForm } from "./settings-form";

export default function ConfiguracoesPage() {
  return (
    <Suspense fallback={null}>
      <ConfiguracoesContent />
    </Suspense>
  );
}

async function ConfiguracoesContent() {
  const business = await requireBusiness();
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-xl font-semibold tracking-tight">Configurações</h1>
      <p className="mt-1 text-sm text-zinc-600">
        Página pública: <span className="font-mono">/{business.slug}</span> (o endereço não pode ser alterado aqui).
      </p>
      <div className="mt-6">
        <SettingsForm
          timezones={listTimeZones()}
          values={{
            name: business.name,
            timezone: business.timezone,
            minNoticeMinutes: business.min_notice_minutes,
            bufferMinutes: business.buffer_minutes,
            cancelNoticeMinutes: business.cancel_notice_minutes,
          }}
        />
      </div>
    </div>
  );
}

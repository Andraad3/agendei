import { Suspense } from "react";
import { listTimeZones } from "@/lib/validation/common";
import { requireBusiness } from "../_lib/guards";
import { SettingsForm } from "./settings-form";
import { Card, PageHeader } from "@/components/ui";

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
    <div className="flex flex-col items-start gap-5">
      <PageHeader title="Configurações" eyebrow="Conta" description="Personalize os dados e as regras da sua página pública." />
      <p className="text-sm text-muted">
        Página pública: <span className="font-mono">/{business.slug}</span> (o endereço não pode ser alterado aqui).
      </p>
      <Card className="w-full max-w-2xl">
        <SettingsForm
          timezones={listTimeZones()}
          values={{
            name: business.name,
            timezone: business.timezone,
            minNoticeMinutes: business.min_notice_minutes,
            bufferMinutes: business.buffer_minutes,
            cancelNoticeMinutes: business.cancel_notice_minutes,
            bio: business.bio ?? "",
            whatsapp: business.whatsapp ?? "",
            instagram: business.instagram ?? "",
            address: business.address ?? "",
            accentColor: business.accent_color,
            slug: business.slug,
          }}
        />
      </Card>
    </div>
  );
}

import { Suspense } from "react";
import { listTimeZones } from "@/lib/validation/common";
import { requireBusiness } from "../_lib/guards";
import { SettingsForm } from "./settings-form";
import { ButtonLink, PageHeader } from "@/components/ui";
import { ExternalLink } from "lucide-react";
import { Settings } from "lucide-react";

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
      <PageHeader
        title="Configurações"
        eyebrow="Conta"
        tone="teal"
        icon={Settings}
        description="Personalize os dados e as regras da sua página pública."
        actions={(
          <ButtonLink href={`/${business.slug}`} variant="subtle" target="_blank" rel="noopener">
            <ExternalLink aria-hidden="true" className="size-4" /> Ver página
          </ButtonLink>
        )}
      />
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
        }}
      />
    </div>
  );
}

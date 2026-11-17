import { Suspense } from "react";
import { listTimeZones } from "@/lib/validation/common";
import { requireBusiness } from "../_lib/guards";
import { SettingsForm } from "./settings-form";
import { ButtonLink, Card, PageHeader, PhotoUpload } from "@/components/ui";
import { urlDaFoto } from "@/lib/fotos/url";
import { enviarFotoDoNegocio, removerFotoDoNegocio } from "./foto-actions";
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
      <Card className="flex w-full max-w-2xl flex-col gap-5">
        <PhotoUpload
          nome={business.name}
          colorKey={business.slug}
          fotoUrl={urlDaFoto(business.photo_key)}
          enviar={enviarFotoDoNegocio}
          remover={removerFotoDoNegocio}
          titulo="Foto ou logo do negócio"
        />
      </Card>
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
          bannerUrl: urlDaFoto(business.banner_key),
          bannerTint: business.banner_tint,
        }}
      />
    </div>
  );
}

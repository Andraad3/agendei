import { Suspense } from "react";
import { PainelShell } from "@/components/painel/painel-shell";
import { requireStaff } from "./_lib/guards";
import { urlDaFoto } from "@/lib/fotos/url";

export default function ProfissionalLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page" />}>
      <ShellContent>{children}</ShellContent>
    </Suspense>
  );
}

async function ShellContent({ children }: { children: React.ReactNode }) {
  const { email, vinculo } = await requireStaff();
  return (
    <PainelShell
      perfil="profissional"
      nomeDoNegocio={vinculo.businessName}
      chaveDoNegocio={vinculo.businessSlug}
      fotoDoNegocio={urlDaFoto(vinculo.businessPhotoKey)}
      subtitulo={`Profissional · ${vinculo.staffName}`}
      profissional={{ nome: vinculo.staffName, chave: vinculo.staffId, fotoUrl: urlDaFoto(vinculo.staffPhotoKey) }}
      email={email}
      linksExtras={[{ href: `/${vinculo.businessSlug}`, label: "Ver página pública", icone: "publico", externo: true }]}
    >
      {children}
    </PainelShell>
  );
}

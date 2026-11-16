import { Suspense } from "react";
import { getOwner, getOwnerBusiness } from "./_lib/session";
import { PainelShell, type LinkExtra } from "@/components/painel/painel-shell";
import { buscarVinculoDoProfissional } from "@/lib/profissional/vinculo";
import { urlDaFoto } from "@/lib/fotos/url";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-page" />}><ShellContent>{children}</ShellContent></Suspense>;
}

async function ShellContent({ children }: { children: React.ReactNode }) {
  const [business, owner] = await Promise.all([getOwnerBusiness(), getOwner()]);
  // Dono que também é profissional ganha o atalho para a própria agenda (fica no painel do dono).
  const vinculo = owner ? await buscarVinculoDoProfissional(owner.userId) : null;
  const linksExtras: LinkExtra[] = [];
  if (business) linksExtras.push({ href: `/${business.slug}`, label: "Ver página pública", icone: "publico", externo: true });
  if (vinculo) linksExtras.push({ href: "/profissional", label: "Minha agenda de profissional", icone: "profissional" });

  return (
    <PainelShell
      perfil="dono"
      nomeDoNegocio={business?.name ?? "Agendei"}
      chaveDoNegocio={business?.slug ?? "agendei"}
      fotoDoNegocio={urlDaFoto(business?.photo_key)}
      subtitulo="Agendei"
      email={owner?.email ?? ""}
      linksExtras={linksExtras}
    >
      {children}
    </PainelShell>
  );
}

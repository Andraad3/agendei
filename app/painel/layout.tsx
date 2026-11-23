import { Suspense } from "react";
import { getOwner, getOwnerBusiness } from "./_lib/session";
import { PainelShell } from "@/components/painel/painel-shell";
import { buscarVinculoDoProfissional } from "@/lib/profissional/vinculo";
import { urlDaFoto } from "@/lib/fotos/url";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-page" />}><ShellContent>{children}</ShellContent></Suspense>;
}

async function ShellContent({ children }: { children: React.ReactNode }) {
  const [business, owner] = await Promise.all([getOwnerBusiness(), getOwner()]);
  // Dono que também é profissional ganha o atalho para a própria agenda (fica no painel do dono).
  const vinculo = owner ? await buscarVinculoDoProfissional(owner.userId) : null;
  return (
    <PainelShell
      perfil="dono"
      nomeDoNegocio={business?.name ?? "Agendei"}
      chaveDoNegocio={business?.slug ?? "agendei"}
      fotoDoNegocio={urlDaFoto(business?.photo_key)}
      subtitulo="Painel do dono"
      email={owner?.email ?? ""}
      slugPublico={business?.slug ?? null}
      agendaDeProfissional={Boolean(vinculo)}
    >
      {children}
    </PainelShell>
  );
}

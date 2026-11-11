import { Suspense } from "react";
import { getOwner, getOwnerBusiness } from "./_lib/session";
import { PainelShell } from "@/components/painel/painel-shell";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-page" />}><ShellContent>{children}</ShellContent></Suspense>;
}
async function ShellContent({ children }: { children: React.ReactNode }) {
  const [business, owner] = await Promise.all([getOwnerBusiness(), getOwner()]);
  return <PainelShell business={business} email={owner?.email ?? ""} publicHref={business ? `/${business.slug}` : undefined}>{children}</PainelShell>;
}

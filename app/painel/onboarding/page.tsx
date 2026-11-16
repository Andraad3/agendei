import { Suspense } from "react";
import { redirect } from "next/navigation";
import { listTimeZones } from "@/lib/validation/common";
import { getOwner, getOwnerBusiness } from "../_lib/session";
import { buscarVinculoDoProfissional } from "@/lib/profissional/vinculo";
import { OnboardingForm } from "./onboarding-form";
import { Card, PageHeader } from "@/components/ui";

export default function OnboardingPage() {
  return (
    <Suspense fallback={null}>
      <OnboardingGate />
    </Suspense>
  );
}

async function OnboardingGate() {
  const owner = await getOwner();
  if (!owner) redirect("/login");
  if (await getOwnerBusiness()) redirect("/painel/agenda");
  // Profissional sem negócio próprio não faz onboarding: vai para o painel dele.
  if (await buscarVinculoDoProfissional(owner.userId)) redirect("/profissional");

  // Sem nome de cadastro: o dono digita o próprio nome como profissional.
  const ownerName = "";

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6 text-center"><PageHeader title="Vamos criar o seu negócio" eyebrow="Passo 1 de 1" description="Leva menos de 1 minuto. Você pode mudar tudo depois." /></div>
      <Card>
        <OnboardingForm timezones={listTimeZones()} defaultOwnerName={ownerName} />
      </Card>
    </div>
  );
}

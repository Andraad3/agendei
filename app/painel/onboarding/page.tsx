import { Suspense } from "react";
import { redirect } from "next/navigation";
import { listTimeZones } from "@/lib/validation/common";
import { getOwner, getOwnerBusiness } from "../_lib/session";
import { OnboardingForm } from "./onboarding-form";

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

  const ownerName = typeof owner.user_metadata?.name === "string" ? owner.user_metadata.name : "";

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-xl font-semibold tracking-tight">Vamos criar o seu negócio</h1>
      <p className="mt-1 text-sm text-zinc-600">Leva menos de 1 minuto. Você pode mudar tudo depois.</p>
      <div className="mt-6">
        <OnboardingForm timezones={listTimeZones()} defaultOwnerName={ownerName} />
      </div>
    </div>
  );
}

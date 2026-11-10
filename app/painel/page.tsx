import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getOwner, getOwnerBusiness } from "./_lib/session";

export default function PainelIndex() {
  return (
    <Suspense fallback={null}>
      <Redirector />
    </Suspense>
  );
}

async function Redirector(): Promise<null> {
  const owner = await getOwner();
  if (!owner) redirect("/login");
  const business = await getOwnerBusiness();
  redirect(business ? "/painel/agenda" : "/painel/onboarding");
}

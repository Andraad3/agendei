import { Suspense } from "react";
import { redirect } from "next/navigation";
import { destinoDepoisDoLogin } from "@/lib/profissional/destino";
import { getOwner } from "./_lib/session";

export default function PainelIndex() {
  return (
    <Suspense fallback={null}>
      <Redirector />
    </Suspense>
  );
}

/** Dono vai para a agenda; profissional para o próprio painel; quem não é nada, para o onboarding. */
async function Redirector(): Promise<null> {
  const owner = await getOwner();
  if (!owner) redirect("/login");
  redirect(await destinoDepoisDoLogin(owner.userId));
}

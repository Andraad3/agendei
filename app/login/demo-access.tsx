import { connection } from "next/server";
import { entrarComContaDemo } from "./actions";
import { Button } from "@/components/ui";
import { UserRound } from "lucide-react";

/**
 * Botão da conta de demonstração. Só aparece quando as duas variáveis existem no servidor.
 * Lê o ambiente em request time (connection), para não ficar congelado no build.
 */
export async function DemoAccess() {
  await connection();
  if (!process.env.DEMO_OWNER_EMAIL || !process.env.DEMO_OWNER_PASSWORD) {
    return null;
  }

  return (
    <form action={entrarComContaDemo} className="flex flex-col gap-3 border-t border-zinc-200 pt-6">
      <p className="text-sm text-zinc-600">Quer só conhecer o painel? Entre com a conta de demonstração.</p>
      <Button type="submit" variant="default" className="w-full whitespace-nowrap px-2 py-2.5 text-xs sm:text-sm"><UserRound size={17} className="shrink-0"/><span>Entrar com a conta de demonstração</span></Button>
    </form>
  );
}

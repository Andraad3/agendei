import { connection } from "next/server";
import { entrarComContaDemo, entrarComContaDemoDoProfissional } from "./actions";
import { Button } from "@/components/ui";
import { UserRound, Clock3 } from "lucide-react";

/**
 * Botões das contas de demonstração. Cada um só aparece quando as duas variáveis da conta
 * existem no servidor (DEMO_OWNER_* para o dono, DEMO_STAFF_* para o profissional). Lê o ambiente
 * em request time (connection), para não ficar congelado no build.
 */
export async function DemoAccess() {
  await connection();
  const temDono = Boolean(process.env.DEMO_OWNER_EMAIL && process.env.DEMO_OWNER_PASSWORD);
  const temProfissional = Boolean(process.env.DEMO_STAFF_EMAIL && process.env.DEMO_STAFF_PASSWORD);
  if (!temDono && !temProfissional) return null;

  return (
    <div className="flex flex-col gap-3 border-t border-zinc-200 pt-6">
      <p className="text-sm text-zinc-600">Quer só conhecer o painel? Entre com uma conta de demonstração.</p>
      {temDono && (
        <form action={entrarComContaDemo} className="flex flex-col">
          <Button type="submit" variant="default" className="w-full whitespace-nowrap px-2 py-2.5 text-xs sm:text-sm">
            <UserRound size={17} className="shrink-0" />
            <span>Entrar com a conta de demonstração</span>
          </Button>
        </form>
      )}
      {temProfissional && (
        <form action={entrarComContaDemoDoProfissional} className="flex flex-col">
          <Button type="submit" variant="default" className="w-full whitespace-nowrap px-2 py-2.5 text-xs sm:text-sm">
            <Clock3 size={17} className="shrink-0" />
            <span>Entrar como profissional (demo)</span>
          </Button>
        </form>
      )}
    </div>
  );
}

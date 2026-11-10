import { connection } from "next/server";
import { entrarComContaDemo } from "./actions";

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
      <button
        type="submit"
        className="rounded-lg border border-zinc-300 px-4 py-3 text-base font-medium text-zinc-900 hover:bg-zinc-50"
      >
        Entrar com a conta de demonstração
      </button>
    </form>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/login/actions";
import { PainelNav } from "@/components/painel/painel-nav";
import { getOwnerBusiness } from "./_lib/session";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <Link href="/painel" className="text-sm font-semibold tracking-tight">
              Agendei
            </Link>
            <Suspense fallback={null}>
              <BusinessName />
            </Suspense>
          </div>
          <form action={signOut}>
            <button type="submit" className="text-sm text-zinc-600 hover:text-zinc-900">
              Sair
            </button>
          </form>
        </div>
        <div className="mx-auto max-w-5xl px-4 pb-2">
          <PainelNav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}

async function BusinessName() {
  const business = await getOwnerBusiness();
  if (!business) return null;
  return <p className="truncate text-xs text-zinc-500">{business.name}</p>;
}

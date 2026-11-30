import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/marca";
import { ButtonLink } from "@/components/ui";

/**
 * Conteúdo da 404, compartilhado entre `app/not-found.tsx` (dentro do layout) e
 * `app/global-not-found.tsx` (página própria, sem layout).
 */
export function PaginaNaoEncontrada() {
  return (
    <main className="flex min-h-screen flex-col bg-page text-text">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-5">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <Logo altura={26} />
        </Link>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 pb-20 pt-8">
        <h1>
          <span className="block font-display text-7xl font-black leading-none tracking-tight text-marca sm:text-8xl">404</span>
          <span className="mt-4 block text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Página não encontrada</span>
        </h1>
        <p className="mt-4 text-base leading-7 text-muted">
          O endereço pode estar errado ou a página mudou de lugar. Volte ao início ou veja a página de demonstração de um negócio.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/" variant="primary" size="lg">
            <ArrowLeft size={18} aria-hidden="true" />
            Voltar ao início
          </ButtonLink>
          <ButtonLink href="/navalha-do-odair" variant="default" size="lg">
            Ver a página da Navalha do Odair
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}

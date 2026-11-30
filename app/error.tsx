"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { Logo } from "@/components/marca";
import { Button, ButtonLink } from "@/components/ui";

/**
 * Erro numa rota (dentro do layout raiz, então com a marca). O Next não mostra a mensagem original
 * em produção: só o `digest`, que casa com o log do servidor.
 */
export default function Erro({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col bg-page text-text">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-5">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <Logo altura={26} />
        </Link>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 pb-20 pt-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-marca">Algo deu errado</p>
        <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Não foi possível abrir esta página</h1>
        <p className="mt-4 text-base leading-7 text-muted">
          Foi um problema nosso, não seu. Tente de novo; se continuar, volte ao início e tente mais tarde.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button type="button" variant="primary" size="lg" onClick={() => retry()}>
            <RotateCcw size={18} aria-hidden="true" />
            Tentar de novo
          </Button>
          <ButtonLink href="/" variant="default" size="lg">
            Voltar ao início
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}

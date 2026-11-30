"use client";

import "./globals.css";
import { bigShoulders, instrumentSans } from "./fonts";

/**
 * Erro do próprio layout raiz (quando nem a casca renderiza). Substitui o layout, então traz o
 * próprio html/body e as fontes; as cores seguem o sistema (prefers-color-scheme).
 */
export default function ErroGlobal({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="pt-BR" className={`${instrumentSans.variable} ${bigShoulders.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-page text-text">
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-16">
          <p className="font-display text-2xl font-black text-marca">agendei</p>
          <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight">Algo deu errado</h1>
          <p className="mt-4 text-base leading-7 text-muted">Não foi possível carregar o Agendei agora. Tente de novo em instantes.</p>
          <div className="mt-8">
            <button
              type="button"
              onClick={() => retry()}
              className="inline-flex min-h-11 items-center justify-center rounded-sm bg-primary px-5 text-base font-semibold text-primary-contrast hover:bg-primary-hover"
            >
              Tentar de novo
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}

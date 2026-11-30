import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { bigShoulders, instrumentSans } from "./fonts";
import { SCRIPT_DO_TEMA } from "@/lib/tema/preferencia";
import { origemDoSite } from "@/lib/seo";
import { ToastProvider } from "@/components/ui";
import "./globals.css";

const DESCRICAO = "Página de reservas, agenda em tempo real e lembretes por e-mail para negócios de horário marcado.";

// Lê APP_URL por requisição: a imagem Docker não recebe a variável no build, e os endereços de
// og:image precisam da origem real. Os metadados das páginas filhas herdam daqui.
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return {
    metadataBase: new URL(origemDoSite()),
    title: {
      default: "Agendei · Agendamento online para horário marcado",
      template: "%s · Agendei",
    },
    description: DESCRICAO,
    applicationName: "Agendei",
    openGraph: {
      siteName: "Agendei",
      locale: "pt_BR",
      type: "website",
      description: DESCRICAO,
    },
    twitter: { card: "summary_large_image", description: DESCRICAO },
  };
}

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF8F3" },
    { media: "(prefers-color-scheme: dark)", color: "#15130E" },
  ],
};

/**
 * Marcador de requisição: com cacheComponents, o metadata que lê APP_URL precisa de uma parte
 * dinâmica na rota para o restante continuar pré-renderizado (a casca fica estática).
 */
async function AguardaRequisicao() {
  await connection();
  return null;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      // O script abaixo pode definir data-tema antes da hidratação.
      suppressHydrationWarning
      className={`${instrumentSans.variable} ${bigShoulders.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_DO_TEMA }} />
      </head>
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <AguardaRequisicao />
        </Suspense>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}

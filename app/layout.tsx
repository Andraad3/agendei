import type { Metadata, Viewport } from "next";
import { bigShoulders, instrumentSans } from "./fonts";
import { SCRIPT_DO_TEMA } from "@/lib/tema/preferencia";
import { ToastProvider } from "@/components/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agendei",
  description: "Agendamento online para pequenos negócios",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF8F3" },
    { media: "(prefers-color-scheme: dark)", color: "#15130E" },
  ],
};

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
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}

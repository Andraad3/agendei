import Link from "next/link";
import { CadastroForm } from "./cadastro-form";
import { CalendarCheck } from "lucide-react";

export default function CadastroPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-12">
      <section className="rounded-lg border border-border bg-surface p-6 shadow-[0_1px_1px_#091E4240,0_0_1px_#091E424F] sm:p-8">
      <Link href="/" className="mb-5 flex items-center gap-2 font-semibold"><CalendarCheck size={20} className="text-primary"/>Agendei</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Criar conta no Agendei</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Já tem conta?{" "}
          <Link href="/login" className="font-medium text-primary underline">
            Entrar
          </Link>
          .
        </p>
      </div>
      <CadastroForm />
      </section>
    </main>
  );
}

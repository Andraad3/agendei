import Link from "next/link";
import { CadastroForm } from "./cadastro-form";

export default function CadastroPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-12">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Criar conta no Agendei</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Já tem conta?{" "}
          <Link href="/login" className="font-medium text-zinc-900 underline">
            Entrar
          </Link>
          .
        </p>
      </div>
      <CadastroForm />
    </main>
  );
}

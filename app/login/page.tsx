import Link from "next/link";
import { Suspense } from "react";
import { DemoAccess } from "./demo-access";
import { LoginForm } from "./login-form";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-12">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Entrar no Agendei</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Ainda não tem conta?{" "}
          <Link href="/cadastro" className="font-medium text-zinc-900 underline">
            Cadastre-se
          </Link>
          .
        </p>
      </div>
      <Suspense fallback={null}>
        <DemoError searchParams={searchParams} />
      </Suspense>
      <LoginForm />
      <Suspense fallback={null}>
        <DemoAccess />
      </Suspense>
    </main>
  );
}

async function DemoError({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  if (erro !== "demo") return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
      Não foi possível entrar com a conta de demonstração agora.
    </p>
  );
}

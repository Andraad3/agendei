import Link from "next/link";
import { Suspense } from "react";
import { DemoAccess } from "./demo-access";
import { LoginForm } from "./login-form";
import { CalendarCheck } from "lucide-react";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-12">
      <section className="rounded-lg border border-border bg-surface p-6 shadow-[0_1px_1px_#091E4240,0_0_1px_#091E424F] sm:p-8">
      <Link href="/" className="mb-5 flex items-center gap-2 font-semibold"><CalendarCheck size={20} className="text-primary"/>Agendei</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Entrar no Agendei</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Ainda não tem conta?{" "}
          <Link href="/cadastro" className="font-medium text-primary underline">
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
      </section>
    </main>
  );
}

async function DemoError({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  if (erro !== "demo") return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-bg p-3 text-sm text-danger">
      Não foi possível entrar com a conta de demonstração agora.
    </p>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { DemoAccess } from "./demo-access";
import { LoginForm } from "./login-form";
import { Logo } from "@/components/marca";
import { CalendarDays, Clock3, Scissors } from "lucide-react";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  return (
    <main className="grid min-h-screen w-full flex-1 lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-marca-fundo p-12 text-marca-texto lg:flex lg:flex-col lg:justify-between">
        <Link href="/" className="flex w-fit items-center"><Logo altura={28}/></Link>
        <div className="relative z-10 max-w-lg"><p className="text-sm font-semibold uppercase tracking-widest text-marca-texto">Sua rotina em boas mãos</p><h2 className="mt-4 text-4xl font-semibold leading-tight">Mais tempo para atender. Mais leveza para organizar.</h2><p className="mt-4 text-lg text-marca-texto">Uma agenda colorida e organizada para você cuidar do seu negócio.</p><div className="mt-8 space-y-3 rounded-2xl bg-black/15 p-5 backdrop-blur"><div className="flex items-center gap-3 rounded-xl bg-surface p-3 text-text"><span className="grid size-9 place-items-center rounded-lg bg-hover text-muted"><Clock3 size={18}/></span><div><strong className="block text-sm">09:30 · Mariana</strong><span className="text-xs text-muted">Corte de cabelo</span></div></div><div className="flex items-center gap-3 rounded-xl bg-surface p-3 text-text"><span className="grid size-9 place-items-center rounded-lg bg-hover text-muted"><Scissors size={18}/></span><div><strong className="block text-sm">10:15 · Lucas</strong><span className="text-xs text-muted">Barba</span></div></div><div className="flex items-center gap-3 rounded-xl bg-surface p-3 text-text"><span className="grid size-9 place-items-center rounded-lg bg-hover text-muted"><CalendarDays size={18}/></span><div><strong className="block text-sm">11:00 · Rafael</strong><span className="text-xs text-muted">Corte + barba</span></div></div></div></div>
        <p className="text-xs text-marca-texto">Agendei · Sua agenda, do seu jeito.</p>
      </aside>
      <section className="relative flex min-h-screen items-center justify-center bg-page px-4 py-12 before:absolute before:inset-x-0 before:top-0 before:h-2 before:bg-marca-fundo lg:bg-surface lg:before:hidden">
      <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-8 lg:border-0 lg:shadow-none">
      <Link href="/" className="mb-5 flex w-fit items-center lg:hidden"><Logo altura={22}/></Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Entrar no Agendei</h1>
      </div>
      <Suspense fallback={null}>
        <DemoError searchParams={searchParams} />
      </Suspense>
      <LoginForm />
      <Suspense fallback={null}>
        <DemoAccess />
      </Suspense>
      <p className="mt-5 text-center text-sm text-muted">Ainda não tem conta?{" "}<Link href="/cadastro" className="font-medium text-primary underline">Cadastre-se</Link>.</p>
      </div></section>
    </main>
  );
}

async function DemoError({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  if (erro !== "demo" && erro !== "demo-profissional") return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-bg p-3 text-sm text-danger">
      Não foi possível entrar com a conta de demonstração agora.
    </p>
  );
}

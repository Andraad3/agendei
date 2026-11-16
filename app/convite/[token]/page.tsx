import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { tokenDeConviteValido } from "@/lib/profissional/convite";
import { buscarConvite } from "@/lib/profissional/convites";
import { ConviteForm } from "./convite-form";

/** Página pública do convite do profissional (E1). O token é a credencial: não há login prévio. */
export default function PaginaDoConvite(props: PageProps<"/convite/[token]">) {
  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center bg-page px-4 py-12">
      <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-8">
        <Link href="/" className="mb-5 flex items-center gap-2 font-semibold">
          <CalendarCheck size={20} className="text-primary" aria-hidden="true" />
          Agendei
        </Link>
        <Suspense fallback={null}>
          <Convite {...props} />
        </Suspense>
      </div>
    </main>
  );
}

async function Convite({ params }: PageProps<"/convite/[token]">) {
  await connection();
  const { token } = await params;
  const convite = tokenDeConviteValido(token) ? await buscarConvite(token) : null;

  if (!convite) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Convite inválido</h1>
        <p className="text-sm text-zinc-600">
          Este convite não vale mais. Ele pode ter expirado, já ter sido usado ou ter sido trocado por um link novo.
          Peça um novo link ao dono do negócio.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold tracking-tight">
          {convite.staffName}, você foi convidado para a agenda da {convite.businessName}
        </h1>
        <p className="text-sm text-zinc-600">Pelo painel você acompanha os seus atendimentos e cria os seus bloqueios de horário.</p>
      </div>
      <ConviteForm token={token} email={convite.email} contaExiste={convite.contaExiste} />
    </div>
  );
}

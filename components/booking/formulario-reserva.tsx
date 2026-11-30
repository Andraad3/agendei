"use client";

import Link from "next/link";
import { useActionState, useState, type FormEvent } from "react";
import { reservarHorario } from "@/app/[slug]/actions";
import type { Slot } from "@/lib/availability";
import { dadosClienteSchema, type DadosCliente } from "@/lib/validation/booking";
import { formatarTelefoneReserva } from "@/lib/telefone-reserva";
import { formatarDataLonga, formatarHora } from "./datas";
import { ESTADO_INICIAL, type EstadoReserva } from "./estado";
import { ListaHorarios } from "./lista-horarios";
import { Alert, Button, Card, Input, Label } from "@/components/ui";
import { BilheteResumo } from "./moldura";

type DadosFormulario = {
  slug: string;
  servicoId: string;
  profissional: string;
  dia: string;
  inicio: string;
  candidatos: string[];
  fuso: string;
  urlHorarios: string;
  urlDias: string;
  nomeServico: string;
  nomeProfissional: string;
  preco?: number;
};

type Escolha = { inicio: string; candidatos: string[] };
type Erros = Partial<Record<keyof DadosCliente, string>>;

export function FormularioReserva(props: DadosFormulario) {
  const [estado, acao, pendente] = useActionState<EstadoReserva, FormData>(reservarHorario, ESTADO_INICIAL);
  const [cliente, setCliente] = useState<DadosCliente>({ nome: "", email: "", telefone: "" });
  const [erros, setErros] = useState<Erros>({});
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [conflitoResolvido, setConflitoResolvido] = useState<EstadoReserva | null>(null);

  const atual = escolha ?? { inicio: props.inicio, candidatos: props.candidatos };
  const conflito = estado.status === "slot_taken" && conflitoResolvido !== estado ? estado : null;
  const data = formatarDataLonga(atual.inicio, props.fuso);
  const quando = conflito ? data : `${data} às ${formatarHora(atual.inicio, props.fuso)}`;

  function escolherNovoHorario(slot: Slot) {
    setEscolha({ inicio: slot.start, candidatos: slot.staffIds });
    setConflitoResolvido(estado);
  }

  function editar(campo: keyof DadosCliente, valor: string) {
    const texto = campo === "telefone" ? formatarTelefoneReserva(valor) : valor;
    setCliente((anterior) => ({ ...anterior, [campo]: texto }));
    if (erros[campo]) {
      const resultado = dadosClienteSchema.shape[campo].safeParse(texto);
      setErros((anteriores) => ({ ...anteriores, [campo]: resultado.success ? undefined : resultado.error.issues[0].message }));
    }
  }

  function validar(e: FormEvent<HTMLFormElement>) {
    const resultado = dadosClienteSchema.safeParse(cliente);
    if (resultado.success) return;

    e.preventDefault();
    const campos = resultado.error.flatten().fieldErrors;
    setErros({ nome: campos.nome?.[0], email: campos.email?.[0], telefone: campos.telefone?.[0] });
    const primeiro = resultado.error.issues[0].path[0];
    if (typeof primeiro === "string") {
      const input = e.currentTarget.elements.namedItem(primeiro);
      if (input instanceof HTMLInputElement) requestAnimationFrame(() => input.focus());
    }
  }

  return (
    <>
      <div className="pb-2">
        <BilheteResumo servico={props.nomeServico} preco={props.preco} profissional={props.nomeProfissional} quando={quando} />
      </div>
      {conflito ? (
        <section className="mt-3 space-y-4">
          <Alert tone="warning" tamanho="lg">{conflito.mensagem}</Alert>
          <h2 className="font-display text-3xl font-black">Escolha outro horário</h2>
          {conflito.slots.length === 0 ? (
            <p>Nenhum horário livre neste dia.</p>
          ) : (
            <ListaHorarios slots={conflito.slots} fuso={props.fuso} onEscolher={escolherNovoHorario} />
          )}
          <Link href={props.urlDias} className="inline-flex min-h-11 items-center font-semibold underline">Ver outro dia</Link>
        </section>
      ) : (
        <form action={acao} onSubmit={validar} noValidate className="mt-3 flex flex-1 flex-col gap-4 motion-safe:animate-entrada">
          <input type="hidden" name="slug" value={props.slug} />
          <input type="hidden" name="servicoId" value={props.servicoId} />
          <input type="hidden" name="profissional" value={props.profissional} />
          <input type="hidden" name="dia" value={props.dia} />
          <input type="hidden" name="inicio" value={atual.inicio} />
          <input type="hidden" name="staffIds" value={atual.candidatos.join(",")} />

          <Card className="space-y-4 p-4 sm:p-5">
            <Campo label="Nome" name="nome" autoComplete="name" value={cliente.nome} erro={erros.nome} onChange={editar} />
            <Campo label="E-mail" name="email" type="email" autoComplete="email" value={cliente.email} erro={erros.email} onChange={editar} />
            <Campo label="Telefone com DDD" name="telefone" type="tel" autoComplete="tel" value={cliente.telefone} erro={erros.telefone} onChange={editar} />
          </Card>
          {estado.status === "erro" && <Alert tone="danger" tamanho="lg">{estado.mensagem}</Alert>}

          <div className="sticky bottom-0 z-10 mt-auto grid gap-1 rounded-t-lg bg-[var(--negocio-profundo)] p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <Button type="submit" variant="ticket" disabled={pendente} className="w-full">
              {pendente ? "Reservando…" : "Confirmar reserva"}
            </Button>
            <Link href={props.urlHorarios} className="flex min-h-11 items-center justify-center text-center text-sm font-semibold underline">
              Escolher outro horário
            </Link>
          </div>
        </form>
      )}
    </>
  );
}

function Campo({ label, name, value, onChange, erro, type = "text", autoComplete }: {
  label: string;
  name: keyof DadosCliente;
  value: string;
  onChange: (campo: keyof DadosCliente, valor: string) => void;
  erro?: string;
  type?: string;
  autoComplete: string;
}) {
  const id = `reserva-${name}`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type={type}
        required
        value={value}
        autoComplete={autoComplete}
        onChange={(e) => onChange(name, e.target.value)}
        tamanho="lg"
        className="scroll-mb-32"
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
      />
      {erro && <p id={`${id}-erro`} className="text-sm text-danger">{erro}</p>}
    </div>
  );
}

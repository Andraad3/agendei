"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { reservarHorario } from "@/app/[slug]/actions";
import type { Slot } from "@/lib/availability";
import { formatarDataLonga, formatarHora } from "./datas";
import type { EstadoReserva } from "./estado";
import { ESTADO_INICIAL } from "./estado";
import { ListaHorarios } from "./lista-horarios";
import { BOTAO_PRIMARIO, CAMPO_INPUT, CARTAO } from "./estilos";

export type DadosFormulario = {
  slug: string;
  servicoId: string;
  profissional: string;
  dia: string;
  inicio: string;
  candidatos: string[];
  fuso: string;
  urlHorarios: string;
};

type Cliente = { nome: string; email: string; telefone: string };
type Escolha = { inicio: string; candidatos: string[] };

/**
 * Último passo: dados do cliente. Os campos são controlados, então sobrevivem a um
 * conflito de horário. Em `slot_taken`, a lista recarregada aparece no lugar do formulário.
 */
export function FormularioReserva(props: DadosFormulario & { nomeServico: string; nomeProfissional: string }) {
  const [estado, acao, pendente] = useActionState<EstadoReserva, FormData>(reservarHorario, ESTADO_INICIAL);
  const [cliente, setCliente] = useState<Cliente>({ nome: "", email: "", telefone: "" });
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  // Guarda o estado de conflito já respondido pelo usuário, para a lista não reabrir sozinha.
  const [conflitoResolvido, setConflitoResolvido] = useState<EstadoReserva | null>(null);

  const atual = escolha ?? { inicio: props.inicio, candidatos: props.candidatos };
  const conflito = estado.status === "slot_taken" && conflitoResolvido !== estado ? estado : null;

  function escolherNovoHorario(slot: Slot) {
    setEscolha({ inicio: slot.start, candidatos: slot.staffIds });
    setConflitoResolvido(estado);
  }

  if (conflito) {
    return (
      <section className={`${CARTAO} space-y-4`}>
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-base text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {conflito.mensagem}
        </p>
        <h2 className="text-lg font-semibold">Escolha outro horário</h2>
        {conflito.slots.length === 0 ? (
          <p className="text-zinc-600 dark:text-zinc-400">Nenhum horário livre neste dia.</p>
        ) : (
          <ListaHorarios slots={conflito.slots} fuso={props.fuso} onEscolher={escolherNovoHorario} />
        )}
        <Link href={props.urlHorarios} className="block text-center text-base underline">
          Ver outro dia
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className={`${CARTAO} space-y-1`}>
        <p className="text-sm text-zinc-500">Resumo</p>
        <p className="text-lg font-semibold">{props.nomeServico}</p>
        <p className="text-base text-zinc-700 dark:text-zinc-300">
          {props.nomeProfissional} · {formatarDataLonga(atual.inicio, props.fuso)} às{" "}
          {formatarHora(atual.inicio, props.fuso)}
        </p>
      </section>

      <form action={acao} className="space-y-4">
        <input type="hidden" name="slug" value={props.slug} />
        <input type="hidden" name="servicoId" value={props.servicoId} />
        <input type="hidden" name="profissional" value={props.profissional} />
        <input type="hidden" name="dia" value={props.dia} />
        <input type="hidden" name="inicio" value={atual.inicio} />
        <input type="hidden" name="staffIds" value={atual.candidatos.join(",")} />

        <Campo label="Nome" name="nome" autoComplete="name" value={cliente.nome}
          onChange={(v) => setCliente((c) => ({ ...c, nome: v }))} />
        <Campo label="E-mail" name="email" type="email" autoComplete="email" inputMode="email" value={cliente.email}
          onChange={(v) => setCliente((c) => ({ ...c, email: v }))} />
        <Campo label="Telefone com DDD" name="telefone" type="tel" autoComplete="tel" inputMode="tel" value={cliente.telefone}
          onChange={(v) => setCliente((c) => ({ ...c, telefone: v }))} />

        {estado.status === "erro" && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-base text-red-800 dark:bg-red-950 dark:text-red-200">
            {estado.mensagem}
          </p>
        )}

        <button type="submit" disabled={pendente} className={BOTAO_PRIMARIO}>
          {pendente ? "Reservando…" : "Confirmar reserva"}
        </button>
        <Link href={props.urlHorarios} className="block text-center text-base text-zinc-600 underline dark:text-zinc-400">
          Escolher outro horário
        </Link>
      </form>
    </div>
  );
}

function Campo({
  label,
  name,
  value,
  onChange,
  type = "text",
  ...resto
}: {
  label: string;
  name: string;
  value: string;
  onChange: (valor: string) => void;
  type?: string;
  autoComplete?: string;
  inputMode?: "email" | "tel" | "text";
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{label}</span>
      <input
        name={name}
        type={type}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={CAMPO_INPUT}
        {...resto}
      />
    </label>
  );
}

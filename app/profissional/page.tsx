import { redirect } from "next/navigation";

/** Entrada do painel do profissional: a agenda. */
export default function ProfissionalIndex() {
  redirect("/profissional/agenda");
}

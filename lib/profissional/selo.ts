import type { Tom } from "@/components/ui/tons";
import type { EstadoDeAcesso } from "./convites";

export type Selo = { texto: string; tom: Tom };

/** Texto do estado de acesso: o rótulo é texto (não só cor). */
export const ROTULO_DO_ACESSO: Record<EstadoDeAcesso, Selo> = {
  "com-acesso": { texto: "Com acesso", tom: "success" },
  "convite-enviado": { texto: "Convite enviado", tom: "warning" },
  "sem-acesso": { texto: "Sem acesso", tom: "neutral" },
};

/** Reúne a situação do cadastro e do painel num único selo. */
export function seloDoProfissional(ativo: boolean, acesso: EstadoDeAcesso): Selo {
  const rotulo = ROTULO_DO_ACESSO[acesso];
  return {
    texto: `${ativo ? "Ativo" : "Inativo"} · ${rotulo.texto}`,
    tom: ativo ? rotulo.tom : "neutral",
  };
}

import { describe, expect, it } from "vitest";
import { ROTULO_DO_ACESSO, seloDoProfissional } from "./selo";

describe("seloDoProfissional", () => {
  it("ativo mostra a situação e o estado do acesso", () => {
    expect(seloDoProfissional(true, "com-acesso")).toEqual({ texto: "Ativo · Com acesso", tom: "success" });
    expect(seloDoProfissional(true, "convite-enviado")).toEqual({ texto: "Ativo · Convite enviado", tom: "warning" });
    expect(seloDoProfissional(true, "sem-acesso")).toEqual({ texto: "Ativo · Sem acesso", tom: "neutral" });
  });

  it("inativo mantém o estado de acesso com tom neutro", () => {
    for (const acesso of Object.keys(ROTULO_DO_ACESSO) as (keyof typeof ROTULO_DO_ACESSO)[]) {
      expect(seloDoProfissional(false, acesso)).toEqual({ texto: `Inativo · ${ROTULO_DO_ACESSO[acesso].texto}`, tom: "neutral" });
    }
  });
});

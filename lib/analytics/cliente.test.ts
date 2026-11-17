import { describe, expect, it } from "vitest";
import { corpoDoEvento, eventoDoClique } from "./cliente";

describe("eventoDoClique", () => {
  it("clique em serviço leva o id do serviço", () => {
    expect(eventoDoClique({ evento: "service_click", servico: "abc" })).toEqual({ kind: "service_click", serviceId: "abc" });
  });

  it("service_click sem id não gera evento", () => {
    expect(eventoDoClique({ evento: "service_click" })).toBeNull();
  });

  it.each(["whatsapp_click", "instagram_click", "map_click", "share_click"])("%s não leva id", (tipo) => {
    expect(eventoDoClique({ evento: tipo })).toEqual({ kind: tipo });
  });

  it("tipos que não são de clique (page_view, step_view) são ignorados", () => {
    expect(eventoDoClique({ evento: "page_view" })).toBeNull();
    expect(eventoDoClique({ evento: "step_view" })).toBeNull();
  });

  it("sem marca nenhuma, nada", () => {
    expect(eventoDoClique({})).toBeNull();
    expect(eventoDoClique({ evento: "" })).toBeNull();
  });
});

describe("corpoDoEvento", () => {
  it("é JSON com os campos do evento", () => {
    expect(JSON.parse(corpoDoEvento({ slug: "x", kind: "page_view" }))).toEqual({ slug: "x", kind: "page_view" });
  });
});

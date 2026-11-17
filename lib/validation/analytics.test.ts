import { describe, expect, it } from "vitest";
import { eventoSchema, LIMITE_CORPO_BYTES } from "./analytics";

const SERVICO = "11111111-2222-4333-8444-555555555555";

describe("eventoSchema", () => {
  it("aceita page_view simples", () => {
    expect(eventoSchema.safeParse({ slug: "barbearia-do-ze", kind: "page_view" }).success).toBe(true);
  });

  it("aceita service_click com serviço", () => {
    expect(eventoSchema.safeParse({ slug: "x", kind: "service_click", serviceId: SERVICO }).success).toBe(true);
  });

  it("service_click sem serviço é inválido", () => {
    expect(eventoSchema.safeParse({ slug: "x", kind: "service_click" }).success).toBe(false);
  });

  it("step_view exige step", () => {
    expect(eventoSchema.safeParse({ slug: "x", kind: "step_view" }).success).toBe(false);
    expect(eventoSchema.safeParse({ slug: "x", kind: "step_view", step: "dados" }).success).toBe(true);
  });

  it("step só com step_view", () => {
    expect(eventoSchema.safeParse({ slug: "x", kind: "page_view", step: "dia" }).success).toBe(false);
  });

  it("step fora da lista é inválido", () => {
    expect(eventoSchema.safeParse({ slug: "x", kind: "step_view", step: "pagamento" }).success).toBe(false);
  });

  it("tipo desconhecido é inválido", () => {
    expect(eventoSchema.safeParse({ slug: "x", kind: "login" }).success).toBe(false);
  });

  it("slug fora do formato é inválido", () => {
    expect(eventoSchema.safeParse({ slug: "Barbearia Do Zé", kind: "page_view" }).success).toBe(false);
    expect(eventoSchema.safeParse({ slug: "", kind: "page_view" }).success).toBe(false);
  });

  it("serviceId que não é uuid é inválido", () => {
    expect(eventoSchema.safeParse({ slug: "x", kind: "service_click", serviceId: "nao-e-uuid" }).success).toBe(false);
  });

  it("campos extras são ignorados (não vão para o banco)", () => {
    const r = eventoSchema.safeParse({ slug: "x", kind: "page_view", ip: "1.2.3.4", email: "a@b.c" });
    expect(r.success).toBe(true);
    if (r.success) expect(Object.keys(r.data).sort()).toEqual(["kind", "slug"]);
  });

  it("limite do corpo é 1 KB", () => {
    expect(LIMITE_CORPO_BYTES).toBe(1024);
  });
});

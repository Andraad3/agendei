import { describe, expect, it } from "vitest";
import { isAuthorizedCronRequest } from "./cron-auth";

const SEGREDO = "segredo-de-teste-com-tamanho-razoavel-123";

describe("isAuthorizedCronRequest", () => {
  it("aceita o Bearer com o segredo exato", () => {
    expect(isAuthorizedCronRequest(`Bearer ${SEGREDO}`, SEGREDO)).toBe(true);
  });

  it("recusa sem cabeçalho", () => {
    expect(isAuthorizedCronRequest(null, SEGREDO)).toBe(false);
    expect(isAuthorizedCronRequest(undefined, SEGREDO)).toBe(false);
    expect(isAuthorizedCronRequest("", SEGREDO)).toBe(false);
  });

  it("recusa um segredo errado, mesmo com o mesmo prefixo ou tamanho", () => {
    expect(isAuthorizedCronRequest(`Bearer ${SEGREDO}x`, SEGREDO)).toBe(false);
    expect(isAuthorizedCronRequest(`Bearer ${SEGREDO.slice(0, -1)}`, SEGREDO)).toBe(false);
    expect(isAuthorizedCronRequest(`Bearer ${"x".repeat(SEGREDO.length)}`, SEGREDO)).toBe(false);
  });

  it("exige o esquema Bearer (Basic, token solto ou só o segredo não passam)", () => {
    expect(isAuthorizedCronRequest(`Basic ${SEGREDO}`, SEGREDO)).toBe(false);
    expect(isAuthorizedCronRequest(SEGREDO, SEGREDO)).toBe(false);
    expect(isAuthorizedCronRequest(`bearer ${SEGREDO}`, SEGREDO)).toBe(false);
    expect(isAuthorizedCronRequest(`Bearer `, SEGREDO)).toBe(false);
  });

  it("sem CRON_SECRET definido, nada passa (nem mesmo um Bearer vazio ou igual a vazio)", () => {
    expect(isAuthorizedCronRequest(`Bearer ${SEGREDO}`, undefined)).toBe(false);
    expect(isAuthorizedCronRequest(`Bearer ${SEGREDO}`, null)).toBe(false);
    expect(isAuthorizedCronRequest(`Bearer ${SEGREDO}`, "")).toBe(false);
    expect(isAuthorizedCronRequest("Bearer ", "")).toBe(false);
  });
});

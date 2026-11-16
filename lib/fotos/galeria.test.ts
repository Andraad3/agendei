import { describe, expect, it } from "vitest";
import {
  agruparFotosPorServico,
  contador,
  direcaoDoDeslizar,
  indiceDoScroll,
  indiceVizinho,
  LIMIAR_DESLIZAR_PX,
} from "./galeria";

describe("agruparFotosPorServico", () => {
  it("agrupa por serviço e mantém a ordem de position dentro de cada grupo", () => {
    const grupos = agruparFotosPorServico([
      { id: "c", service_id: "s1", position: 2 },
      { id: "a", service_id: "s1", position: 0 },
      { id: "x", service_id: "s2", position: 0 },
      { id: "b", service_id: "s1", position: 1 },
    ]);
    expect(grupos.get("s1")?.map((f) => f.id)).toEqual(["a", "b", "c"]);
    expect(grupos.get("s2")?.map((f) => f.id)).toEqual(["x"]);
    expect(grupos.has("s3")).toBe(false);
  });

  it("não altera a lista de entrada", () => {
    const entrada = [
      { service_id: "s", position: 1, id: "b" },
      { service_id: "s", position: 0, id: "a" },
    ];
    agruparFotosPorServico(entrada);
    expect(entrada[0].id).toBe("b");
  });
});

describe("indiceDoScroll", () => {
  it("arredonda para o slide mais próximo", () => {
    expect(indiceDoScroll(0, 300, 4)).toBe(0);
    expect(indiceDoScroll(140, 300, 4)).toBe(0);
    expect(indiceDoScroll(160, 300, 4)).toBe(1);
    expect(indiceDoScroll(600, 300, 4)).toBe(2);
  });

  it("nunca sai da faixa (scroll elástico ou largura zerada)", () => {
    expect(indiceDoScroll(-50, 300, 4)).toBe(0);
    expect(indiceDoScroll(9999, 300, 4)).toBe(3);
    expect(indiceDoScroll(100, 0, 4)).toBe(0);
    expect(indiceDoScroll(100, 300, 0)).toBe(0);
  });
});

describe("indiceVizinho", () => {
  it("anda uma foto e para nas pontas (sem dar a volta)", () => {
    expect(indiceVizinho(0, 3, "proxima")).toBe(1);
    expect(indiceVizinho(2, 3, "proxima")).toBe(2);
    expect(indiceVizinho(0, 3, "anterior")).toBe(0);
    expect(indiceVizinho(1, 3, "anterior")).toBe(0);
    expect(indiceVizinho(0, 0, "proxima")).toBe(0);
  });
});

describe("contador", () => {
  it("mostra posição de 1 a N", () => {
    expect(contador(0, 4)).toBe("1 / 4");
    expect(contador(1, 2)).toBe("2 / 2");
  });
});

describe("direcaoDoDeslizar", () => {
  it("deslizar para a esquerda (delta negativo) vai para a próxima foto", () => {
    expect(direcaoDoDeslizar(-120)).toBe("proxima");
    expect(direcaoDoDeslizar(120)).toBe("anterior");
  });

  it("gesto curto não troca a foto", () => {
    expect(direcaoDoDeslizar(LIMIAR_DESLIZAR_PX - 1)).toBeNull();
    expect(direcaoDoDeslizar(-(LIMIAR_DESLIZAR_PX - 1))).toBeNull();
    expect(direcaoDoDeslizar(LIMIAR_DESLIZAR_PX)).toBe("anterior");
  });
});

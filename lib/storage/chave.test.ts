import { describe, expect, it } from "vitest";
import { chaveDaFotoDoNegocio, chaveDaFotoDoProfissional, chaveDaFotoDoServico, chaveDoBanner, chaveValida } from "./chave";

const NEGOCIO = "11111111-2222-4333-8444-555555555555";
const STAFF = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ID = "00000000-0000-4000-8000-000000000001";

describe("chaveDaFotoDoNegocio / chaveDaFotoDoProfissional", () => {
  it("gera o formato negocios/<negocio>/perfil/<uuid>.webp", () => {
    expect(chaveDaFotoDoNegocio(NEGOCIO, ID)).toBe(`negocios/${NEGOCIO}/perfil/${ID}.webp`);
  });

  it("gera o formato negocios/<negocio>/profissionais/<staff>/<uuid>.webp", () => {
    expect(chaveDaFotoDoProfissional(NEGOCIO, STAFF, ID)).toBe(
      `negocios/${NEGOCIO}/profissionais/${STAFF}/${ID}.webp`,
    );
  });

  it("gera o formato negocios/<negocio>/servicos/<servico>/<uuid>.webp (E3)", () => {
    expect(chaveDaFotoDoServico(NEGOCIO, STAFF, ID)).toBe(`negocios/${NEGOCIO}/servicos/${STAFF}/${ID}.webp`);
    expect(chaveValida(chaveDaFotoDoServico(NEGOCIO, STAFF))).toBe(true);
  });

  it("gera uma key nova a cada chamada (cache imutável)", () => {
    expect(chaveDaFotoDoNegocio(NEGOCIO)).not.toBe(chaveDaFotoDoNegocio(NEGOCIO));
  });

  it("recusa ids que não são uuid (nada de texto do cliente na key)", () => {
    expect(() => chaveDaFotoDoNegocio("../../etc")).toThrow(RangeError);
    expect(() => chaveDaFotoDoProfissional(NEGOCIO, "x", ID)).toThrow(RangeError);
  });

  it("as keys geradas passam na validação", () => {
    expect(chaveValida(chaveDaFotoDoNegocio(NEGOCIO))).toBe(true);
    expect(chaveValida(chaveDaFotoDoProfissional(NEGOCIO, STAFF))).toBe(true);
  });
});

describe("chaveDoBanner (E4)", () => {
  it("gera o formato negocios/<negocio>/banner/<uuid>.webp", () => {
    expect(chaveDoBanner(NEGOCIO, ID)).toBe(`negocios/${NEGOCIO}/banner/${ID}.webp`);
  });

  it("a key do banner passa na validação e muda a cada chamada", () => {
    expect(chaveValida(chaveDoBanner(NEGOCIO))).toBe(true);
    expect(chaveDoBanner(NEGOCIO)).not.toBe(chaveDoBanner(NEGOCIO));
  });

  it("recusa ids que não são uuid", () => {
    expect(() => chaveDoBanner("../../etc")).toThrow(RangeError);
  });
});

describe("chaveValida", () => {
  it.each([
    ["caminho com ..", `negocios/${NEGOCIO}/perfil/../../${ID}.webp`],
    ["caminho absoluto", `/negocios/${NEGOCIO}/perfil/${ID}.webp`],
    ["extensão diferente de .webp", `negocios/${NEGOCIO}/perfil/${ID}.png`],
    ["sufixo a mais", `negocios/${NEGOCIO}/perfil/${ID}.webp.exe`],
    ["pasta fora do formato", `outro/${NEGOCIO}/perfil/${ID}.webp`],
    ["uuid maiúsculo", `negocios/${STAFF.toUpperCase()}/perfil/${ID}.webp`],
    ["barra codificada", `negocios%2F${NEGOCIO}/perfil/${ID}.webp`],
    ["vazia", ""],
    ["pasta de serviço sem id de serviço", `negocios/${NEGOCIO}/servicos/${ID}.webp`],
    ["pasta de serviço com ..", `negocios/${NEGOCIO}/servicos/../${ID}.webp`],
    ["banner sem sufixo de uuid", `negocios/${NEGOCIO}/banner/${ID}x.webp`],
    ["banner com extensão png", `negocios/${NEGOCIO}/banner/${ID}.png`],
    ["banner com ..", `negocios/${NEGOCIO}/banner/../${ID}.webp`],
  ])("recusa %s", (_, key) => {
    expect(chaveValida(key)).toBe(false);
  });
});

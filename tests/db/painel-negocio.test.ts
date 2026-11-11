import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buscarNegocioDoDono, criarNegocio, atualizarNegocio, DonoJaTemNegocio, SlugEmUso } from "@/lib/painel/negocio";
import { captureError, type Owner, type Sql, connectAdmin, connectApp, createOwner, deleteOwner, randomSlug, TZ } from "./helpers";

// Onboarding e configurações do negócio, pelas consultas do painel (withOwner, RLS ligada).

describe("painel: negócio do dono (banco)", () => {
  let admin: Sql;
  let pool: Sql;
  let dono: Owner;
  let outro: Owner;
  const ownerIds: string[] = [];

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(2);
    dono = await createOwner(admin, "painel-dono");
    outro = await createOwner(admin, "painel-outro");
    ownerIds.push(dono.id, outro.id);
  });

  afterAll(async () => {
    for (const id of ownerIds) await deleteOwner(admin, id);
    await pool.end();
    await admin.end();
  });

  it("sem onboarding, buscarNegocioDoDono devolve null", async () => {
    expect(await buscarNegocioDoDono(dono.id, pool)).toBeNull();
  });

  it("cria o negócio com owner_id do usuário da sessão e o dono como profissional, na mesma transação", async () => {
    const slug = randomSlug("onb");
    const { id } = await criarNegocio(
      dono.id,
      { name: "Barbearia Teste", slug, timezone: TZ, profissionalDono: { nome: "Dono Teste", email: dono.email } },
      pool,
    );

    const negocio = await buscarNegocioDoDono(dono.id, pool);
    expect(negocio).toMatchObject({ id, slug, timezone: TZ, min_notice_minutes: 60, buffer_minutes: 10 });

    const [owner] = await admin<{ owner_id: string }[]>`select owner_id from public.businesses where id = ${id}::uuid`;
    expect(owner.owner_id).toBe(dono.id);

    const staff = await admin<{ name: string; email: string }[]>`
      select name, email from public.staff where business_id = ${id}::uuid`;
    expect(staff).toEqual([{ name: "Dono Teste", email: dono.email }]);
  });

  it("um dono só tem um negócio (índice único de owner_id)", async () => {
    const err = await captureError(
      criarNegocio(dono.id, { name: "Segundo", slug: randomSlug("segundo"), timezone: TZ }, pool),
    );
    expect(err).toBeInstanceOf(DonoJaTemNegocio);
  });

  it("slug repetido (de outro dono) vira SlugEmUso, e nada extra é gravado", async () => {
    const slug = randomSlug("repetido");
    await criarNegocio(outro.id, { name: "Outro", slug, timezone: TZ }, pool);

    // Dono sem negócio tentando o mesmo slug: erro de slug, e o profissional não fica órfão.
    const semNegocio = await createOwner(admin, "painel-sem-negocio");
    ownerIds.push(semNegocio.id);
    const err = await captureError(
      criarNegocio(
        semNegocio.id,
        { name: "Tentativa", slug, timezone: TZ, profissionalDono: { nome: "Fantasma", email: null } },
        pool,
      ),
    );
    expect(err).toBeInstanceOf(SlugEmUso);
    expect(await buscarNegocioDoDono(semNegocio.id, pool)).toBeNull();
    const fantasmas = await admin`select id from public.staff where name = 'Fantasma'`;
    expect(fantasmas).toHaveLength(0);
  });

  it("dono não enxerga nem altera negócio de outro dono", async () => {
    const negocioOutro = await buscarNegocioDoDono(outro.id, pool);
    expect(negocioOutro).not.toBeNull();

    // Consulta com o id do negócio do outro: a RLS filtra e o update afeta zero linhas.
    const alterou = await atualizarNegocio(
      dono.id,
      negocioOutro!.id,
      {
        name: "Invadido",
        timezone: TZ,
        minNoticeMinutes: 0,
        bufferMinutes: 0,
        cancelNoticeMinutes: 0,
      },
      pool,
    );
    expect(alterou).toBe(false);

    const [depois] = await admin<{ name: string }[]>`select name from public.businesses where id = ${negocioOutro!.id}::uuid`;
    expect(depois.name).toBe("Outro");
  });

  it("atualiza as configurações do próprio negócio", async () => {
    const negocio = await buscarNegocioDoDono(dono.id, pool);
    const ok = await atualizarNegocio(
      dono.id,
      negocio!.id,
      { name: "Barbearia Nova", timezone: TZ, minNoticeMinutes: 30, bufferMinutes: 5, cancelNoticeMinutes: 90 },
      pool,
    );
    expect(ok).toBe(true);
    expect(await buscarNegocioDoDono(dono.id, pool)).toMatchObject({
      name: "Barbearia Nova",
      min_notice_minutes: 30,
      buffer_minutes: 5,
      cancel_notice_minutes: 90,
    });
  });
});

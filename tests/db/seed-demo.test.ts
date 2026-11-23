import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { verifyPassword } from "@/lib/auth/password";
import { seedAnalyticsDemo, seedDemo, EQUIPE, type RelatorioSeed } from "../../scripts/seed-demo";
import { diaDaSemana, diaLocal, somarDias } from "../../scripts/demo/agenda";
import { buscarDesempenho } from "@/lib/painel/desempenho";
import { connectAdmin, createBooking, deleteBusinesses, deleteOwner, randomSlug, type Sql } from "./helpers";

// Seed de demonstração: roda 2× seguidas no mesmo banco e confere a idempotência. Usa um slug e
// um e-mail aleatórios (não o navalha-do-odair de verdade), e apaga tudo no fim.

const SENHA = `demo-${crypto.randomUUID()}`;

/** Próxima segunda-feira a partir de daqui a `dias`, em AAAA-MM-DD (expediente é seg–sáb). */
function proximoDiaUtil(dias: number): string {
  const d = new Date(Date.now() + dias * 86_400_000);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

describe("seed de demonstração (Postgres)", () => {
  let admin: Sql;
  const slug = randomSlug("demo");
  const email = `demo-${crypto.randomUUID().slice(0, 8)}@example.test`;
  let primeira: RelatorioSeed;
  let segunda: RelatorioSeed;
  let reservaReal: string;

  beforeAll(async () => {
    admin = connectAdmin();
    primeira = await seedDemo(admin, { email, senha: SENHA, slug });

    // Uma reserva real (de visitante, fora dos dias do demo) para provar que o seed não a apaga.
    const [negocio] = await admin<{ id: string }[]>`select id from public.businesses where slug = ${slug}`;
    const [odair] = await admin<{ id: string }[]>`
      select id from public.staff where business_id = ${negocio.id}::uuid and name = 'Odair'`;
    const [corte] = await admin<{ id: string }[]>`
      select id from public.services where business_id = ${negocio.id}::uuid and name = 'Corte na tesoura'`;
    const dia = proximoDiaUtil(40);
    const [real] = await createBooking(
      admin,
      { businessId: negocio.id, serviceId: corte.id, staffId: odair.id },
      `${dia}T11:00:00-03:00`,
      { name: "Visitante Real", email: "visitante-real@example.test" },
    );
    reservaReal = real.id;

    segunda = await seedDemo(admin, { email, senha: SENHA, slug });
  });

  afterAll(async () => {
    if (!admin) return;
    if (primeira) {
      await deleteBusinesses(admin, [primeira.negocioId]);
      await deleteOwner(admin, primeira.donoId);
    }
    await admin.end({ timeout: 5 });
  });

  it("a segunda execução reaproveita o mesmo dono e o mesmo negócio", () => {
    expect(segunda.donoId).toBe(primeira.donoId);
    expect(segunda.negocioId).toBe(primeira.negocioId);
  });

  it("não duplica equipe, serviços nem expediente (cada bloco de trabalho é uma linha)", async () => {
    const [{ staff, servicos, horas }] = await admin<{ staff: number; servicos: number; horas: number }[]>`
      select
        (select count(*)::int from public.staff where business_id = ${primeira.negocioId}::uuid) as staff,
        (select count(*)::int from public.services where business_id = ${primeira.negocioId}::uuid) as servicos,
        (select count(*)::int from public.working_hours wh join public.staff s on s.id = wh.staff_id
          where s.business_id = ${primeira.negocioId}::uuid) as horas`;
    const esperadoDeHoras = EQUIPE.reduce((total, p) => total + p.dias.length * p.blocos.length, 0);
    expect(staff).toBe(EQUIPE.length);
    expect(servicos).toBe(4);
    expect(horas).toBe(esperadoDeHoras);
    expect(segunda.linhasDeExpediente).toBe(horas);
  });

  it("recria as reservas demo com o mesmo número de criadas", () => {
    expect(segunda.reservas.apagadas).toBe(primeira.reservas.criadas);
    expect(segunda.reservas.criadas).toBe(primeira.reservas.criadas);
    expect(segunda.reservas.puladas).toBe(0);
    expect(segunda.confirmadasNoNegocio.demo).toBe(primeira.confirmadasNoNegocio.demo);
    // A reserva real foi criada entre as duas execuções: fora as demo, só ela sobra.
    expect(segunda.confirmadasNoNegocio.total - segunda.confirmadasNoNegocio.demo).toBe(1);
  });

  it("não apaga a reserva real do visitante", async () => {
    const [linha] = await admin<{ status: string }[]>`select status from public.bookings where id = ${reservaReal}::uuid`;
    expect(linha?.status).toBe("confirmed");
  });

  it("a agenda tem reservas hoje e em todos os dias úteis da semana atual (segunda a sábado)", async () => {
    const hoje = diaLocal(new Date());
    // Segunda desta semana. Domingo conta como o fim da semana anterior (como em janelaDaSemana).
    const aoDomingo = diaDaSemana(hoje);
    const segunda = somarDias(hoje, aoDomingo === 0 ? -6 : 1 - aoDomingo);
    const semanaAtual = [0, 1, 2, 3, 4, 5].map((n) => somarDias(segunda, n));

    const linhas = await admin<{ dia: string; n: number }[]>`
      select to_char(lower(period) at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as dia, count(*)::int as n
        from public.bookings
       where business_id = ${primeira.negocioId}::uuid and customer_email like '%@demo.example.test'
       group by 1`;
    const porDia = new Map(linhas.map((l) => [l.dia, l.n]));
    for (const dia of semanaAtual) {
      expect(porDia.get(dia) ?? 0, `reservas em ${dia}`).toBeGreaterThan(0);
    }
    if (aoDomingo !== 0) expect(porDia.get(hoje) ?? 0, "reservas de hoje").toBeGreaterThan(0);
  });

  it("nenhuma reserva nasce no instante do seed: created_at fica no passado e se espalha pelos dias", async () => {
    const [linha] = await admin<{ noFuturo: number; dias: number; criadasAgora: number }[]>`
      select count(*) filter (where created_at > now())::int as "noFuturo",
             count(distinct date_trunc('day', created_at at time zone 'America/Sao_Paulo'))::int as dias,
             count(*) filter (where created_at > now() - interval '1 minute')::int as "criadasAgora"
        from public.bookings
       where business_id = ${primeira.negocioId}::uuid and customer_email like '%@demo.example.test'`;
    expect(linha.noFuturo).toBe(0);
    expect(linha.criadasAgora).toBe(0);
    expect(linha.dias).toBeGreaterThanOrEqual(5);
  });

  it("grava o dono com a senha em argon2id, e o e-mail em minúsculas", async () => {
    const [usuario] = await admin<{ password_hash: string; email: string }[]>`
      select email, password_hash from public.users where id = ${primeira.donoId}::uuid`;
    expect(usuario.email).toBe(email.toLowerCase());
    expect(usuario.password_hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(SENHA, usuario.password_hash)).toBe(true);
  });
});

describe("seed de demonstração com analytics (SEED_DEMO_ANALYTICS)", () => {
  let admin: Sql;
  const slug = randomSlug("demo-analytics");
  const email = `demo-an-${crypto.randomUUID().slice(0, 8)}@example.test`;
  let relatorio: RelatorioSeed;
  let hoje: string;

  beforeAll(async () => {
    admin = connectAdmin();
    relatorio = await seedDemo(admin, { email, senha: SENHA, slug });
    const [linha] = await admin<{ dia: string }[]>`
      select to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as dia`;
    hoje = linha.dia;
    await seedAnalyticsDemo(admin, relatorio.negocioId, hoje);
  });

  afterAll(async () => {
    if (!admin) return;
    if (relatorio) await deleteBusinesses(admin, [relatorio.negocioId]);
    if (relatorio) await deleteOwner(admin, relatorio.donoId);
    await admin.end({ timeout: 5 });
  });

  it("o funil fica monotônico nos 7, 30 e 90 dias (visitantes ≥ serviço ≥ horário ≥ reservas)", async () => {
    for (const periodo of [7, 30, 90] as const) {
      const d = await buscarDesempenho(relatorio.donoId, { id: relatorio.negocioId, timezone: "America/Sao_Paulo" }, hoje, periodo, admin);
      const f = d.atual;
      expect(f.visitantes, `visitantes (${periodo} dias)`).toBeGreaterThanOrEqual(f.escolheramServico);
      expect(f.escolheramServico, `escolheram serviço (${periodo} dias)`).toBeGreaterThanOrEqual(f.escolheramHorario);
      expect(f.escolheramHorario, `escolheram horário (${periodo} dias)`).toBeGreaterThanOrEqual(f.reservas);
      expect(f.reservas, `reservas (${periodo} dias)`).toBeGreaterThan(0);
    }
  });

  it("as reservas do histórico têm created_at retroativo e nunca no futuro", async () => {
    const [linha] = await admin<{ futuras: number; antigas: number }[]>`
      select count(*) filter (where created_at > now())::int as futuras,
             count(*) filter (where created_at < lower(period) - interval '8 days')::int as antigas
        from public.bookings where business_id = ${relatorio.negocioId}::uuid and customer_email like '%@historico.demo.example.test'`;
    expect(linha.futuras).toBe(0);
    expect(linha.antigas).toBe(0);
  });

  it("a demo tem os quatro status de reserva (confirmada, concluída, falta e cancelada)", async () => {
    const linhas = await admin<{ status: string }[]>`
      select distinct status::text as status from public.bookings where business_id = ${relatorio.negocioId}::uuid`;
    expect(linhas.map((l) => l.status).sort()).toEqual(["cancelled", "completed", "confirmed", "no_show"]);
  });
});

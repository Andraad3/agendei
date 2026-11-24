import { expect, test } from "@playwright/test";
import { apagarDono, sql, sufixo } from "./helpers/banco";
import { cadastrarDono } from "./helpers/sessao";
import { VIEWPORT_CELULAR } from "./helpers/reserva";

test("dono: cadastro, onboarding, serviço, profissional, horário e página pública", async ({ page }) => {
  const email = `dono-${sufixo()}@example.test`;
  const senha = `senha-${crypto.randomUUID()}`;
  const id = sufixo();
  const slug = `barbearia-${id}`;
  const nome = `Barbearia E2E ${id}`;

  try {
    // Cadastro com e-mail e senha: cai no painel, que leva ao onboarding.
    await cadastrarDono(page, email, senha);

    // Onboarding: nome, endereço (slug) e fuso (padrão: América/São Paulo).
    await expect(page.getByRole("heading", { name: "Vamos criar o seu negócio" })).toBeVisible();
    await page.getByLabel("Nome do negócio").fill(nome);
    await page.getByLabel("Endereço da sua página").fill(slug);
    await expect(page.getByLabel("Fuso horário")).toHaveValue("America/Sao_Paulo");
    await page.getByLabel("Eu também atendo clientes").uncheck();
    await page.getByRole("button", { name: "Criar meu negócio" }).click();
    // Depois de criar, o painel abre na agenda (não no onboarding).
    await page.waitForURL((url) => url.pathname.startsWith("/painel") && !url.pathname.includes("onboarding"));

    // Serviço.
    await page.goto("/painel/servicos");
    await page.getByRole("button", { name: "Novo serviço" }).click();
    await page.getByLabel("Nome", { exact: true }).fill("Corte");
    await page.getByLabel("Duração (min)").fill("30");
    await page.getByLabel("Preço (R$)").fill("40,00");
    await page.getByRole("button", { name: "Adicionar serviço" }).click();
    await expect(page.getByText("Serviço criado.")).toBeVisible();
    const cartaoServico = page.getByRole("list", { name: "Lista de serviços" }).getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "Corte", exact: true }),
    });
    await expect(cartaoServico).toBeVisible();
    await expect(cartaoServico.getByText("30 min", { exact: true })).toBeVisible();
    await expect(cartaoServico.getByText(/R\$ 40,00/)).toBeVisible();

    // Profissional que faz o serviço.
    await page.goto("/painel/profissionais");
    await page.getByRole("button", { name: "Novo profissional" }).click();
    await page.getByLabel("Nome", { exact: true }).fill("Ana Souza");
    await page.getByLabel("Corte", { exact: true }).check();
    await page.getByRole("button", { name: "Adicionar profissional" }).click();
    await expect(page.getByText("Profissional criado.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ana Souza", exact: true })).toBeVisible();
    // Confirma o vínculo entre profissional e serviço no banco.
    await expect
      .poll(async () => {
        const [linha] = await sql()<{ n: number }[]>`
          select count(*)::int as n from public.staff_services ss
          join public.staff s on s.id = ss.staff_id
          join public.services sv on sv.id = ss.service_id
          join public.businesses b on b.id = s.business_id
          where b.slug = ${slug} and s.name = 'Ana Souza' and sv.name = 'Corte'`;
        return linha.n;
      }, { timeout: 15_000 })
      .toBe(1);

    // Horário: segunda a sexta, 09:00–18:00 (o padrão de cada faixa).
    await page.goto("/painel/horarios");
    for (const dia of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]) {
      await page
        .getByRole("group", { name: dia, exact: true })
        .getByRole("button", { name: "+ Adicionar faixa" })
        .click();
    }
    await page.getByRole("button", { name: "Salvar horários" }).click();

    // Banco: as cinco faixas da Ana foram gravadas.
    await expect
      .poll(async () => {
        const [linha] = await sql()<{ n: number }[]>`
          select count(*)::int as n from public.working_hours wh
          join public.staff s on s.id = wh.staff_id
          join public.businesses b on b.id = s.business_id
          where b.slug = ${slug} and s.name = 'Ana Souza'`;
        return linha.n;
      }, { timeout: 15_000 })
      .toBe(5);

    // Página pública no celular: o serviço aparece para o cliente.
    await page.setViewportSize(VIEWPORT_CELULAR);
    await page.goto(`/${slug}`);
    await expect(page.getByRole("heading", { name: nome, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Agende um horário" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Corte\s*30\s+min\s+·\s+R\$/ }).first()).toBeVisible();
  } finally {
    await apagarDono(email);
  }
});

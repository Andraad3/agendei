import { expect, test as base } from "@playwright/test";
import { apagarDono, apagarNegocio, criarNegocio, sql, sufixo, type Negocio } from "./helpers/banco";
import { diaDeReserva } from "./helpers/datas";
import { entrarComSenha } from "./helpers/sessao";

// Painel do profissional (E1): o dono convida, o profissional abre o link copiado, cria a senha,
// vê só a própria agenda, bloqueia horário, e o dono vê o bloqueio. Reservas novas aparecem na
// agenda dele sem recarregar.

// Negócio por teste (SQL direto), como no fixture padrão. Antes do teste, o Zé ganha um e-mail
// único, que é o do convite.
const test = base.extend<{ negocio: Negocio }>({
  negocio: async ({}, aplicar) => {
    const negocio = await criarNegocio({ rotulo: "dono-profissional" });
    try {
      await aplicar(negocio);
    } finally {
      await apagarNegocio(negocio);
    }
  },
});

/** Lugar do dia e hora (fuso fixo de Brasília, sem horário de verão desde 2019). */
const naHora = (dia: string, hora: string) => `${dia}T${hora}:00-03:00`;

/** dd/mm/aaaa, como a agenda do dono mostra a data. */
const dataBr = (dia: string) => dia.split("-").reverse().join("/");

/** Reserva do Carlos (colega do mesmo negócio), com o Corte, direto pela função de reserva. */
async function reservarComCarlos(negocio: Negocio, inicio: string, nome: string) {
  await sql()`
    select id from public.create_booking(
      ${negocio.id}::uuid, ${negocio.corteId}::uuid, ${negocio.carlosId}::uuid, ${inicio}::timestamptz,
      ${nome}::text, ${`${nome.replace(/\W+/g, "").toLowerCase()}@example.test`}::text, '+5511988887777'::text)`;
}

/** Reserva do Zé (o profissional convidado), pela mesma função de reserva do formulário público. */
async function reservarComZe(negocio: Negocio, inicio: string, nome: string) {
  await sql()`
    select id from public.create_booking(
      ${negocio.id}::uuid, ${negocio.corteId}::uuid, ${negocio.zeId}::uuid, ${inicio}::timestamptz,
      ${nome}::text, ${`${nome.replace(/\W+/g, "").toLowerCase()}@example.test`}::text, '+5511977776666'::text)`;
}

async function emailDoZe(negocio: Negocio): Promise<string> {
  const email = `ze-convite-${sufixo()}@example.test`;
  await sql()`update public.staff set email = ${email} where id = ${negocio.zeId}::uuid`;
  return email;
}

test.describe("painel do profissional", () => {
  test("dono convida, profissional aceita e vê só a própria agenda; bloqueio e tempo real", async ({ page, browser, negocio }) => {
    const dia = diaDeReserva(3);
    const emailZe = await emailDoZe(negocio);
    const sufixoTeste = sufixo();
    const nomeDoZe = `Cliente do Zé ${sufixoTeste}`;
    const nomeDoCarlos = `Cliente do Carlos ${sufixoTeste}`;
    const nomeNovo = `Cliente novo ${sufixoTeste}`;
    const senha = `senha-zé-${sufixoTeste}`;

    try {
      // 1. Reservas: uma do Zé e uma do colega Carlos, no mesmo dia.
      await reservarComZe(negocio, naHora(dia, "10:00"), nomeDoZe);
      await reservarComCarlos(negocio, naHora(dia, "11:00"), nomeDoCarlos);

      // 2. Dono convida o Zé e copia o link.
      await entrarComSenha(page, negocio.dono.email, negocio.dono.senha);
      await page.goto("/painel/profissionais");
      await page.getByRole("button", { name: "Editar Zé", exact: true }).click();
      await page.getByRole("dialog", { name: "Editar Zé" }).getByRole("tab", { name: "Acesso" }).click();
      await page.getByRole("button", { name: "Convidar para o painel" }).click();
      await expect(page.getByText("Convite enviado.")).toBeVisible();
      const link = await page.getByLabel("Link do convite").inputValue();
      expect(link).toMatch(/\/convite\/[A-Za-z0-9_-]{43}$/);

      // 3. Profissional abre o link, cria a senha e cai no painel dele.
      const anonimo = await browser.newContext({ locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
      const convidado = await anonimo.newPage();
      try {
        await convidado.goto(link);
        await expect(convidado.getByRole("heading", { name: /você foi convidado para a agenda da/ })).toBeVisible();
        await expect(convidado.getByLabel("E-mail do convite")).toHaveValue(emailZe);
        await convidado.getByLabel(/^Crie uma senha/).fill(senha);
        await convidado.getByLabel("Repita a senha").fill(senha);
        await convidado.getByRole("button", { name: "Criar conta e aceitar" }).click();
        await convidado.waitForURL(/\/profissional\/agenda/);

        // 4. Vê a reserva dele, nunca a do colega.
        await convidado.goto(`/profissional/agenda?view=dia&date=${dia}`);
        const reservas = convidado.getByRole("list", { name: "Reservas" });
        await expect(reservas.getByText(nomeDoZe, { exact: true })).toBeVisible();
        await expect(reservas.getByText(nomeDoCarlos, { exact: true })).toHaveCount(0);
        // Nenhum e-mail de cliente aparece na agenda (o rodapé mostra só o e-mail do próprio profissional).
        await expect(convidado.getByText(/cliente[^\s]*@example\.test/i)).toHaveCount(0);
        await expect(convidado.getByText("ao vivo")).toBeVisible({ timeout: 20_000 });

        // 5. Cria um bloqueio (almoço) pelo painel dele.
        await convidado.goto("/profissional/bloqueios");
        await convidado.getByLabel("Início").fill(`${dia}T12:00`);
        await convidado.getByLabel("Fim").fill(`${dia}T13:00`);
        await convidado.getByRole("button", { name: "Bloquear" }).click();
        await expect(convidado.getByText("Bloqueio criado.")).toBeVisible();

        // 6. A mesma agenda, aberta de novo, recebe uma reserva nova sem recarregar.
        await convidado.goto(`/profissional/agenda?view=dia&date=${dia}`);
        await expect(convidado.getByText("ao vivo")).toBeVisible({ timeout: 20_000 });
        await reservarComZe(negocio, naHora(dia, "15:00"), nomeNovo);
        await expect(convidado.getByRole("list", { name: "Reservas" }).getByText(nomeNovo, { exact: true })).toBeVisible({ timeout: 20_000 });
      } finally {
        await anonimo.close();
      }

      // 7. O dono vê o bloqueio em Bloqueios (na agenda do Zé).
      await page.goto(`/painel/bloqueios?staff=${negocio.zeId}`);
      await expect(page.getByText(`${dataBr(dia)} 12:00`)).toBeVisible();
    } finally {
      await apagarConvidado(emailZe);
    }
  });

  test("conta demo do profissional entra direto em /profissional", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Entrar como profissional (demo)" }).click();
    await page.waitForURL(/\/profissional\/agenda/);
    await expect(page.getByRole("navigation", { name: "Painel" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Minha agenda", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("ao vivo")).toBeVisible({ timeout: 20_000 });
  });
});

/** Remove a conta criada pelo convite (o negócio é apagado pelo fixture; a conta fica sem vínculo). */
async function apagarConvidado(email: string) {
  await apagarDono(email);
}

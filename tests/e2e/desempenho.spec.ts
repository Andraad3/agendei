import { expect } from "@playwright/test";
import { sql, sufixo } from "./helpers/banco";
import { diaDeReserva, FUSO } from "./helpers/datas";
import { entrarComSenha } from "./helpers/sessao";
import { chegarAoFormulario, preencherDadosEConfirmar } from "./helpers/reserva";
import { test } from "./fixtures";

const WHATSAPP = "5511999990000";

/** Número de um cartão ou de um item de lista: o primeiro número do texto do item (ex.: "1.234"). */
function numeroDoItem(texto: string): number {
  const achado = texto.match(/\d[\d.]*/);
  return achado ? Number(achado[0].replace(/\./g, "")) : 0;
}

/** Quantidade de eventos do negócio (leitura pelo superusuário, só para o teste). */
async function contarEventos(negocioId: string, kind?: string): Promise<number> {
  const [linha] = kind
    ? await sql()<{ n: number }[]>`select count(*)::int as n from public.analytics_events where business_id = ${negocioId}::uuid and kind = ${kind}`
    : await sql()<{ n: number }[]>`select count(*)::int as n from public.analytics_events where business_id = ${negocioId}::uuid`;
  return linha.n;
}

/** Dia anterior ao de hoje no fuso do negócio ("YYYY-MM-DD"). */
function diaAnterior(): string {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });
  return fmt.format(new Date(Date.now() - 24 * 60 * 60 * 1000));
}

test.describe("desempenho: visitante, reserva e painel do dono", () => {
  test("clique no WhatsApp e reserva aparecem para o dono; visitas do dono logado não contam", async ({ page, negocio, browser }) => {
    await sql()`update public.businesses set whatsapp = ${WHATSAPP} where id = ${negocio.id}::uuid`;

    // Visitante sem sessão: escolhe um serviço (clique de serviço).
    await page.goto(`/${negocio.slug}`);
    await page.getByRole("link", { name: /Corte\s*30\s+min\s+·\s+R\$/ }).first().click();
    await expect(page.getByRole("heading", { name: /Quem faz corte/ })).toBeVisible();

    // Clica no WhatsApp (o cabeçalho com os contatos só aparece no início do fluxo). A navegação
    // externa é interceptada; a resposta do POST /api/eventos tem de ser 204.
    await page.context().route("https://wa.me/**", (rota) =>
      rota.fulfill({ status: 200, contentType: "text/html", body: "<html><body>wa</body></html>" }),
    );
    await page.goto(`/${negocio.slug}`);
    const respostaDoEvento = page.waitForResponse(
      (r) => r.url().endsWith("/api/eventos") && r.request().method() === "POST" && (r.request().postData() ?? "").includes("whatsapp_click"),
    );
    await page.getByRole("link", { name: "WhatsApp" }).click();
    expect((await respostaDoEvento).status()).toBe(204);

    // Reserva pelo formulário público.
    const dia = diaDeReserva(3);
    const cliente = `cliente-${sufixo()}@example.test`;
    await chegarAoFormulario(page, negocio, { profissional: "Zé", dia });
    await preencherDadosEConfirmar(page, { nome: "Maria Desempenho", email: cliente, telefone: "11988887777" });
    await expect(page).toHaveURL(/\/confirmado/);
    const [reserva] = await sql()<{ status: string }[]>`select status::text as status from public.bookings where customer_email = ${cliente}`;
    expect(reserva.status).toBe("confirmed");

    // Dono, em outro contexto: o painel mostra o visitante, a reserva e o clique no WhatsApp.
    const contextoDoDono = await browser.newContext({ locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
    const painel = await contextoDoDono.newPage();
    await entrarComSenha(painel, negocio.dono.email, negocio.dono.senha);
    await painel.goto("/painel/desempenho?periodo=30");

    const cartoes = painel.getByRole("list", { name: "Números do período" });
    // Título exato: "Reservas" não pode casar o cartão de Conversão ("Reservas ÷ visitantes").
    const itemDe = (titulo: string) => cartoes.getByRole("listitem").filter({ has: painel.getByText(titulo, { exact: true }) });
    const linksDe = painel.getByRole("list", { name: "Cliques nos links" }).getByRole("listitem").filter({ hasText: "WhatsApp" });

    await expect(async () => {
      await painel.reload();
      expect(numeroDoItem(await itemDe("Visitantes").innerText())).toBeGreaterThanOrEqual(1);
      expect(numeroDoItem(await itemDe("Reservas").innerText())).toBeGreaterThanOrEqual(1);
      expect(numeroDoItem(await linksDe.innerText())).toBeGreaterThanOrEqual(1);
    }).toPass({ timeout: 30_000 });

    // Visitas do próprio dono logado não contam: ele abre a página pública no mesmo contexto.
    const visitasAntes = await contarEventos(negocio.id, "page_view");
    const visitantesAntes = numeroDoItem(await itemDe("Visitantes").innerText());
    await painel.goto(`/${negocio.slug}`);
    await expect(painel.getByRole("heading", { name: "Agende um horário" })).toBeVisible();
    await painel.waitForTimeout(3_000);
    expect(await contarEventos(negocio.id, "page_view")).toBe(visitasAntes);
    await painel.goto("/painel/desempenho?periodo=30");
    expect(numeroDoItem(await itemDe("Visitantes").innerText())).toBe(visitantesAntes);

    await contextoDoDono.close();
  });

  test("marcar falta numa reserva passada: FALTOU na agenda e a receita perdida aumenta", async ({ page, negocio }) => {
    // Reserva de ontem, 10:00 (horário de Brasília), criada pelo admin: passou, então dá para marcar falta.
    const ontem = diaAnterior();
    const nome = `Cliente Falta ${sufixo()}`;
    await sql()`
      insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period)
      values (${negocio.id}::uuid, ${negocio.zeId}::uuid, ${negocio.corteId}::uuid, ${nome}, 'falta@example.test', '+5511999990000',
              tstzrange(${`${ontem}T10:00:00-03:00`}::timestamptz, ${`${ontem}T10:30:00-03:00`}::timestamptz, '[)'))`;

    await entrarComSenha(page, negocio.dono.email, negocio.dono.senha);

    // Antes: nenhuma perda no período.
    await page.goto("/painel/desempenho?periodo=30");
    const perdidaDe = (texto: string) => page.getByRole("list", { name: "Números do período" }).getByRole("listitem").filter({ hasText: "Receita perdida" }).getByText(texto);
    await expect(perdidaDe("R$ 0,00")).toBeVisible();

    // Agenda do dia: abrir a reserva e marcar a falta nos detalhes.
    await page.goto(`/painel/agenda?view=dia&date=${ontem}`);
    const cartao = page.getByRole("list", { name: "Reservas" }).getByRole("listitem").filter({ hasText: nome });
    await expect(cartao).toBeVisible();
    await cartao.getByRole("button").click();
    const detalhes = page.getByRole("dialog", { name: nome });
    await detalhes.getByRole("button", { name: `Marcar falta: ${nome}` }).click();
    await expect(detalhes.getByText("FALTOU", { exact: true })).toBeVisible();

    // Desempenho: a receita perdida passa a ser o preço do Corte (R$ 40,00), com 1 falta.
    await page.goto("/painel/desempenho?periodo=30");
    await expect(perdidaDe("R$ 40,00")).toBeVisible();
    await expect(page.getByRole("list", { name: "Números do período" }).getByRole("listitem").filter({ hasText: "Receita perdida" })).toContainText("1 faltas");
  });
});

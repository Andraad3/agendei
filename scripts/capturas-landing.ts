/**
 * Gera as capturas reais da landing (public/landing/*.webp) a partir do app de produção com a demo.
 *
 *   pnpm capturas:landing
 *
 * O que faz, em ordem:
 *   1. `pnpm build` (de produção). Pule com CAPTURAS_SEM_BUILD=1 se o build já está atualizado.
 *   2. `pnpm seed:demo` com fotos e analytics (idempotente). Pule com CAPTURAS_SEM_SEED=1.
 *   3. Sobe `next start` numa porta própria (CAPTURAS_PORTA, padrão 3459) e espera /api/health.
 *   4. Entra no painel com a conta de demonstração e captura: página pública (celular), agenda e
 *      desempenho (desktop). Medidas e nomes vêm de lib/landing/capturas.ts. A agenda usa o dia
 *      mais cheio dos próximos 30 dias que termina até 18h (visão Dia) e recorta só a grade, do
 *      cabeçalho dos profissionais até a linha das 18h. Antes de cada captura espera todas as
 *      imagens da página carregarem, e o script falha se alguma não carregar (foto quebrada).
 *   5. Encerra o servidor que ele mesmo iniciou, pelo PID. Não mata outros processos.
 *
 * Variáveis: DATABASE_URL, DATABASE_ADMIN_URL (para o seed), BOOKING_TOKEN_SECRET, ANALYTICS_SECRET,
 * DEMO_OWNER_EMAIL, DEMO_OWNER_PASSWORD (o login da captura usa a mesma conta do seed).
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import postgres from "postgres";
import sharp from "sharp";
import { CAPTURAS, type ChaveDaCaptura } from "@/lib/landing/capturas";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SAIDA = path.join(RAIZ, "public", "landing");
const PORTA = Number(process.env.CAPTURAS_PORTA ?? 3459);
const ORIGEM = `http://localhost:${PORTA}`;
const NEXT_BIN = path.join(RAIZ, "node_modules", "next", "dist", "bin", "next");

function exigir(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`capturas-landing: defina ${nome} (ver o cabeçalho do script).`);
  return valor;
}

function rodar(comando: string, args: string[], extra: Record<string, string> = {}) {
  const r = spawnSync(comando, args, { cwd: RAIZ, stdio: "inherit", env: { ...process.env, ...extra } });
  if (r.status !== 0) throw new Error(`capturas-landing: \`${comando} ${args.join(" ")}\` falhou (código ${r.status}).`);
}

async function esperarSaude(servidor: ChildProcess, limiteMs = 90_000): Promise<void> {
  const inicio = Date.now();
  while (Date.now() - inicio < limiteMs) {
    if (servidor.exitCode !== null) throw new Error("capturas-landing: o servidor saiu antes de responder.");
    try {
      const res = await fetch(`${ORIGEM}/api/health`);
      if (res.ok) return;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("capturas-landing: o servidor não respondeu em /api/health a tempo.");
}

/**
 * Espera a página assentar: fontes e imagens carregadas, sem depender de `networkidle` (a agenda tem SSE aberto).
 * Falha se alguma imagem renderizada não carregar (`naturalWidth` zero): uma foto quebrada sai como
 * quadrado vazio na captura, e a captura torta não pode substituir a boa em silêncio.
 */
async function assentar(page: Page, nome: string) {
  await page.waitForLoadState("load");
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Imagens com loading="lazy" só baixam perto da tela. Pedir o carregamento agora cobre a página
    // inteira, inclusive as que estão dentro de áreas com rolagem própria.
    for (const img of document.images) img.loading = "eager";
  });
  // Espera as imagens renderizadas terminarem (sucesso ou erro). Imagens com largura zero não aparecem.
  await page.waitForFunction(
    () => [...document.images].every((img) => img.complete || img.getBoundingClientRect().width === 0),
    undefined,
    { timeout: 30_000 },
  );
  const falhas = await page.evaluate(() =>
    [...document.images]
      .filter((img) => img.getBoundingClientRect().width > 0 && !(img.complete && img.naturalWidth > 0))
      .map((img) => img.currentSrc || img.src || "(sem src)"),
  );
  if (falhas.length > 0) {
    throw new Error(`capturas-landing: ${nome}: ${falhas.length} imagem(ns) não carregou(aram): ${falhas.join(", ")}`);
  }
  await page.waitForTimeout(600);
}

/**
 * Dia mais cheio da demo nos próximos 30 dias que termina até 18h (a grade da captura vai até 18h).
 * Consulta só o banco da demo, com a conexão de administrador que o seed já usa.
 */
async function diaMaisCheioDaDemo(): Promise<string> {
  const sql = postgres(exigir("DATABASE_ADMIN_URL"), { max: 1 });
  try {
    const linhas = await sql<{ dia: string; n: number }[]>`
      select to_char(lower(b.period) at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as dia, count(*)::int as n
      from bookings b join businesses n on n.id = b.business_id
      where n.slug = 'navalha-do-odair' and b.status = 'confirmed'
        and lower(b.period) >= now() and lower(b.period) < now() + interval '30 days'
      group by 1
      having max(upper(b.period) at time zone 'America/Sao_Paulo')::time <= time '18:00'
      order by n desc, dia
      limit 1`;
    if (linhas.length === 0) throw new Error("capturas-landing: nenhum dia da demo termina até 18h nos próximos 30 dias.");
    return linhas[0].dia;
  } finally {
    await sql.end();
  }
}

/** Confere as medidas do PNG antes de gravar o WebP: uma captura torta não substitui a boa. */
async function salvar(png: Buffer, chave: ChaveDaCaptura) {
  const medida = CAPTURAS[chave];
  const { width, height } = await sharp(png).metadata();
  if (width !== medida.largura || height !== medida.altura) {
    throw new Error(`capturas-landing: ${chave} saiu ${width}×${height}, esperado ${medida.largura}×${medida.altura}.`);
  }
  const info = await sharp(png).webp({ quality: 82, effort: 5 }).toFile(path.join(SAIDA, medida.arquivo));
  console.log(`capturas-landing: ${medida.arquivo} (${info.width}×${info.height}, ${info.size} bytes)`);
}

async function capturarPublica(navegador: Browser) {
  const contexto: BrowserContext = await navegador.newContext({
    viewport: CAPTURAS.publica.viewport,
    deviceScaleFactor: CAPTURAS.publica.escala,
    isMobile: true,
    hasTouch: true,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
  });
  try {
    const page = await contexto.newPage();
    await page.goto(`${ORIGEM}/navalha-do-odair`);
    await assentar(page, "publica");
    await salvar(await page.screenshot({ type: "png" }), "publica");
  } finally {
    await contexto.close();
  }
}

/**
 * Recorte da grade da visão Dia: do cabeçalho com os profissionais até a linha das 18h (sem a
 * faixa vazia abaixo do último horário). Medido no DOM, em coordenadas da página inteira.
 */
async function recortarGrade(page: Page): Promise<Buffer> {
  const grade = await page.locator(".agenda-grade-viewport").locator("xpath=..").boundingBox();
  const rotulo18 = await page.getByText("18:00", { exact: true }).first().boundingBox();
  if (!grade || !rotulo18) throw new Error("capturas-landing: grade da agenda não encontrada.");
  // A linha das 18h fica logo acima do rótulo "18:00".
  const base = grade.y;
  const altura = Math.round(rotulo18.y - 4 - base);
  return page.screenshot({
    type: "png",
    fullPage: true,
    clip: { x: grade.x, y: base, width: grade.width, height: altura },
  });
}

async function capturarPainel(navegador: Browser) {
  const email = exigir("DEMO_OWNER_EMAIL");
  const senha = exigir("DEMO_OWNER_PASSWORD");
  const contexto = await navegador.newContext({
    viewport: CAPTURAS.agenda.viewport,
    deviceScaleFactor: CAPTURAS.agenda.escala,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  try {
    const page = await contexto.newPage();
    await page.goto(`${ORIGEM}/login`);
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(senha);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL(/\/painel/);

    const dia = await diaMaisCheioDaDemo();
    await page.goto(`${ORIGEM}/painel/agenda?view=dia&date=${dia}`);
    await page.getByRole("list", { name: "Reservas" }).first().waitFor();
    await assentar(page, "agenda");
    await salvar(await recortarGrade(page), "agenda");

    await page.goto(`${ORIGEM}/painel/desempenho?periodo=30`);
    await page.getByRole("list", { name: "Números do período" }).waitFor();
    await assentar(page, "desempenho");
    await salvar(await page.screenshot({ type: "png" }), "desempenho");
  } finally {
    await contexto.close();
  }
}

async function main() {
  // Falha cedo, antes do build, se faltar segredo ou conta.
  exigir("DEMO_OWNER_EMAIL");
  exigir("DEMO_OWNER_PASSWORD");
  exigir("BOOKING_TOKEN_SECRET");
  exigir("ANALYTICS_SECRET");

  if (process.env.CAPTURAS_SEM_BUILD !== "1") rodar("pnpm", ["build"]);
  if (process.env.CAPTURAS_SEM_SEED !== "1") {
    // Fotos e analytics ligados: a landing mostra a página e o desempenho com dados da demo.
    rodar("pnpm", ["seed:demo"], { SEED_DEMO_PHOTOS: "1", SEED_DEMO_ANALYTICS: "1" });
  }

  mkdirSync(SAIDA, { recursive: true });

  // Só este processo é encerrado no fim: o PID do `next start` que ele iniciou.
  const servidor = spawn(process.execPath, [NEXT_BIN, "start", "-p", String(PORTA)], {
    cwd: RAIZ,
    env: { ...process.env, NODE_ENV: "production", APP_URL: ORIGEM },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let erroDoServidor = "";
  servidor.stderr?.on("data", (trecho: Buffer) => {
    erroDoServidor = (erroDoServidor + trecho.toString()).slice(-2000);
  });

  const navegador = await chromium.launch();
  try {
    await esperarSaude(servidor);
    await capturarPublica(navegador);
    await capturarPainel(navegador);
  } catch (erro) {
    if (erroDoServidor) console.error(`capturas-landing: últimas linhas do servidor:\n${erroDoServidor}`);
    throw erro;
  } finally {
    await navegador.close();
    if (servidor.exitCode === null) {
      servidor.kill("SIGTERM");
      await new Promise((r) => servidor.once("exit", r));
    }
  }
  console.log("capturas-landing: pronto");
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});

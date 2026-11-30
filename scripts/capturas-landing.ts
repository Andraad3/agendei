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
 *      desempenho (desktop). Medidas e nomes vêm de lib/landing/capturas.ts.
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

/** Espera a página assentar: fontes e imagens carregadas, sem depender de `networkidle` (a agenda tem SSE aberto). */
async function assentar(page: Page) {
  await page.waitForLoadState("load");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((img) =>
        img.complete ? null : new Promise((resolve) => { img.onload = img.onerror = resolve; }),
      ),
    );
  });
  await page.waitForTimeout(600);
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
    await assentar(page);
    await salvar(await page.screenshot({ type: "png" }), "publica");
  } finally {
    await contexto.close();
  }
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

    await page.goto(`${ORIGEM}/painel/agenda`);
    await page.getByRole("list", { name: "Reservas" }).first().waitFor();
    await assentar(page);
    await salvar(await page.screenshot({ type: "png" }), "agenda");

    await page.goto(`${ORIGEM}/painel/desempenho?periodo=30`);
    await page.getByRole("list", { name: "Números do período" }).waitFor();
    await assentar(page);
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

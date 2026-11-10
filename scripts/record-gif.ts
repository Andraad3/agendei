/**
 * Gera docs/agenda-tempo-real.gif (T9): a agenda do dono aberta enquanto um cliente reserva
 * pela página pública, em outro contexto. Quando a reserva é confirmada, ela aparece na agenda
 * sem recarregar a página.
 *
 * Não é um spec: não roda no `pnpm test:e2e`. Para gerar:
 *
 *   pnpm db:start                      Supabase local no ar (Auth, Realtime, Mailpit)
 *   pnpm build && pnpm start           app em http://localhost:3000 (ou `pnpm dev`)
 *   pnpm exec tsx scripts/record-gif.ts
 *
 * Como funciona: o vídeo gravado é só o da página da agenda do dono. O login acontece antes,
 * numa página descartável do mesmo contexto (os cookies ficam), para que o vídeo da agenda
 * comece já na agenda. O cliente reserva num contexto separado, sem gravação. O vídeo vira
 * GIF com ffmpeg (10 fps, 800 px de largura). Precisa de ffmpeg no PATH (ou FFMPEG=/caminho).
 * Os dados de teste são um negócio criado e apagado no fim.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import { apagarNegocio, criarNegocio, fecharBanco, sufixo } from "../tests/e2e/helpers/banco";
import { diaDeReserva } from "../tests/e2e/helpers/datas";
import { VIEWPORT_CELULAR, chegarAoFormulario, preencherDadosEConfirmar } from "../tests/e2e/helpers/reserva";
import { entrarComMagicLink } from "../tests/e2e/helpers/sessao";

const BASE_URL = process.env.APP_URL ?? "http://localhost:3000";
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const SAIDA = resolve("docs/agenda-tempo-real.gif");
const LIMITE_BYTES = 3 * 1024 * 1024;

const VIEWPORT_DONO = { width: 1100, height: 700 };
const LARGURA_NO_GIF = 800;
const FPS = 10;
const CLIENTE = { nome: "Ana Souza", email: `ana-${sufixo()}@example.com`, telefone: "11955554444" };

/** Tempo com a agenda aberta e vazia antes de o cliente reservar (aparece no início do GIF). */
const MS_AGENDA_VAZIA = 2000;
/** Tempo com a reserva já na agenda antes de encerrar a gravação (aparece no fim do GIF). */
const MS_DEPOIS = 2500;

async function main() {
  const pasta = mkdtempSync(join(tmpdir(), "agendei-gif-"));
  const negocio = await criarNegocio({ rotulo: "gif" });
  const dia = diaDeReserva(3);
  const browser = await chromium.launch();

  try {
    const ctxDono = await browser.newContext({
      locale: "pt-BR",
      timezoneId: "America/Sao_Paulo",
      baseURL: BASE_URL,
      viewport: VIEWPORT_DONO,
      recordVideo: { dir: pasta, size: VIEWPORT_DONO },
    });
    const ctxCliente = await browser.newContext({
      locale: "pt-BR",
      timezoneId: "America/Sao_Paulo",
      baseURL: BASE_URL,
      viewport: VIEWPORT_CELULAR,
    });

    // Login numa página que não será gravada de fato: o vídeo só começa na agenda.
    const login = await ctxDono.newPage();
    await entrarComMagicLink(login, negocio.dono.email);
    await login.close();

    const dono = await ctxDono.newPage();
    await dono.goto(`/painel/agenda?view=dia&date=${dia}`);
    await expect(dono.getByText("ao vivo")).toBeVisible({ timeout: 20_000 });
    await dono.waitForTimeout(MS_AGENDA_VAZIA);

    // Cliente reserva pela página pública, em outro contexto.
    const cliente = await ctxCliente.newPage();
    await chegarAoFormulario(cliente, negocio, { profissional: "Zé", dia });
    await preencherDadosEConfirmar(cliente, CLIENTE);
    await expect(cliente).toHaveURL(/\/confirmado/);

    // A reserva aparece na agenda aberta, sem recarregar.
    await expect(dono.getByText(CLIENTE.nome, { exact: true })).toBeVisible({ timeout: 15_000 });
    await dono.waitForTimeout(MS_DEPOIS);

    const video = await dono.video()!.path();
    await ctxDono.close();
    await ctxCliente.close();

    montarGif(video);
    const tamanho = statSync(SAIDA).size;
    console.log(`[record-gif] ${SAIDA} (${(tamanho / 1024 / 1024).toFixed(2)} MB)`);
    if (tamanho > LIMITE_BYTES) {
      throw new Error("GIF acima de 3 MB: reduza LARGURA_NO_GIF, FPS ou o número de cores");
    }
  } finally {
    await browser.close();
    await apagarNegocio(negocio);
    await fecharBanco();
    if (process.env.GIF_MANTER_VIDEOS) {
      console.log(`[record-gif] vídeos brutos mantidos em ${pasta}`);
    } else {
      rmSync(pasta, { recursive: true, force: true });
    }
  }
}

function montarGif(videoDono: string) {
  const filtro = [
    `[0:v]fps=${FPS},scale=${LARGURA_NO_GIF}:-2,setsar=1,split[s0][s1]`,
    "[s0]palettegen=max_colors=128:stats_mode=diff[paleta]",
    "[s1][paleta]paletteuse=dither=bayer:bayer_scale=4[saida]",
  ].join(";");

  execFileSync(
    FFMPEG,
    ["-y", "-v", "error", "-i", videoDono, "-filter_complex", filtro, "-map", "[saida]", "-loop", "0", SAIDA],
    { stdio: ["ignore", "inherit", "inherit"] },
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[record-gif] falha:", err instanceof Error ? err.message : err);
    process.exit(1);
  });

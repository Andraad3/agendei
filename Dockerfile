# Imagem única do Agendei: o app (Next standalone), o migrador (dist/migrate.mjs) e o worker
# (dist/worker.mjs) saem daqui. O compose escolhe o comando de cada serviço (compose.yml).
# Ver docs/DEPLOY.md.

ARG NODE_IMAGE=node:24-bookworm-slim

# ---------------------------------------------------------------------------
# base: Node 24 com pnpm (via corepack, na versão do campo packageManager).
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS base
ENV NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

# ---------------------------------------------------------------------------
# build: instala tudo (devDependencies são necessárias para `next build` e esbuild) e gera
# .next/standalone + dist/*.mjs. Nada disso sobe para a imagem final além do necessário.
# ---------------------------------------------------------------------------
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm build:scripts

# ---------------------------------------------------------------------------
# runner: só o que roda. Sem devDependencies, sem fontes, sem tests.
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app

# standalone traz o server.js e só os node_modules que o app usa (inclui @node-rs/argon2, que os
# scripts também usam). Os scripts já vêm como bundle em dist/.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/db ./db

# Diretório das fotos com STORAGE_DRIVER=local. O volume `uploads` (compose.yml) herda o dono `node`
# daqui na primeira montagem; sem isso o app não consegue gravar.
RUN mkdir -p /app/.data/uploads && chown -R node:node /app/.data

USER node
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["node", "server.js"]

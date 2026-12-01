# Agendei

[![CI](https://github.com/andraad3/agendei/actions/workflows/ci.yml/badge.svg)](https://github.com/andraad3/agendei/actions/workflows/ci.yml)

**Demo:** https://agendei-demo.vercel.app (versão estática para navegar pelas telas, sem login; nada é salvo)

Agendamento online para pequenos negócios que vivem de horário marcado (barbearia, salão, estúdio, quadra, consultório): uma página pública de reservas, uma agenda que atualiza em tempo real e lembretes automáticos, sem reservas duplicadas.

- Página pública de demonstração: `/navalha-do-odair` (Navalha do Odair, barbearia fictícia, com logo, banner, capas dos serviços e fotos da equipe)
- Painel: em `/login`, entre com a conta de demonstração (botão **Entrar com a conta de demonstração**, quando o servidor tem `DEMO_OWNER_*`) ou crie uma conta em `/cadastro`.
- Painel do profissional: **Entrar como profissional (demo)** (quando o servidor tem `DEMO_STAFF_*`) abre `/profissional`, com a agenda, os bloqueios e os horários do profissional. O dono convida profissionais em **Profissionais**.
- Produção: `docker compose up -d` num servidor com Docker, passo a passo em [`docs/DEPLOY.md`](docs/DEPLOY.md).

## O problema

Esses negócios ainda marcam pelo WhatsApp. O dono perde tempo respondendo, marca dois clientes no mesmo horário e sofre com faltas porque ninguém lembra o cliente. O Agendei dá a cada negócio um link de reservas (que o dono compartilha no Instagram), uma agenda que mostra as reservas assim que entram e lembretes com link para cancelar ou remarcar. O escopo completo está em [`docs/ESCOPO.md`](docs/ESCOPO.md).

![Agenda em tempo real: uma reserva feita pela página pública aparece na agenda aberta, sem recarregar](docs/agenda-tempo-real.gif)

## Arquitetura

```mermaid
flowchart LR
  NAV["Navegador\ncliente (página pública)\ndono (painel)"]
  CADDY["Caddy\nHTTPS automático\nflush_interval -1"]

  subgraph APP["Next.js (app)"]
    PAGES["Server Components\ne Server Actions"]
    SSE["/api/painel/agenda/stream\nSSE"]
    HUB["booking hub\nLISTEN booking_changes"]
  end

  subgraph PG["Postgres 17"]
    ROLES["papéis: agendei_anon\nagendei_owner · agendei_staff · agendei_worker\nRLS + app.user_id"]
    BOOK[("bookings\nEXCLUDE gist")]
    JOBS[("jobs\nFOR UPDATE SKIP LOCKED")]
  end

  WORKER["worker\nrunWorker em loop"]
  MIGRATE["migrate\none-shot, sai com 0"]
  MAILER["Mailer\nConsole ou Resend"]

  NAV -- "HTTPS" --> CADDY
  CADDY -- "reverse_proxy" --> PAGES
  CADDY -- "stream" --> SSE
  PAGES -- "SET LOCAL ROLE\n(withAnon / withOwner)" --> ROLES
  ROLES --> BOOK
  BOOK -- "trigger: NOTIFY\nsó ids" --> HUB
  HUB --> SSE
  BOOK -- "trigger: jobs na\nmesma transação" --> JOBS
  WORKER -- "withWorker" --> JOBS
  WORKER --> MAILER
  MIGRATE -- "migrations\nsenha de agendei_app" --> PG
```

Fluxo de uma reserva: o cliente chama a função `create_booking`, que valida tudo e grava a reserva. Na mesma transação, um trigger enfileira a confirmação e o lembrete na tabela `jobs`. O worker consome a fila e envia os e-mails. Um trigger faz `NOTIFY` com só os ids; o servidor recebe pelo `LISTEN` e empurra o evento para a agenda aberta do dono pelo SSE, que busca os dados pela própria sessão.

No compose, `migrate` roda uma vez antes de `app` e `worker` subirem. Só o `caddy` publica portas; banco, app e worker ficam na rede interna.

Fotos de perfil: o armazenamento fica atrás de uma interface (`lib/storage/`, driver `r2` em produção e `local` em dev e testes); as imagens são reprocessadas no servidor (WebP 512×512, sem EXIF/GPS) e a troca ou remoção enfileira a limpeza do arquivo antigo na fila de jobs.

Galeria dos serviços: o dono publica até 6 fotos por serviço (reordena, escreve o texto alternativo); a página pública mostra a primeira como miniatura e, ao escolher o serviço, uma galeria com tela cheia por teclado e toque. As fotos passam pelo mesmo reprocessamento, e o banco garante o limite de 6 e não mostra fotos de serviços inativos.

Banner de fundo: foto que cobre a página pública atrás de uma camada escura (reprocessada no servidor, com cor média de placeholder), com prévia ao vivo nas Configurações.

## Decisões técnicas e trade-offs

### 1. Sem sobreposição: constraint no banco, lock por profissional

Duas reservas confirmadas do mesmo profissional não podem se sobrepor. A garantia final é uma constraint de exclusão:

```sql
constraint bookings_no_overlap
  exclude using gist (staff_id with =, period with &&) where (status = 'confirmed')
```

**Trade-off:** o intervalo entre atendimentos (buffer) não cabe nessa constraint sem guardar o período expandido. Então o período guardado é só o atendimento, e o buffer é checado em `_check_booking_slot` sob `pg_advisory_xact_lock` por profissional. O lock serializa as reservas do mesmo profissional (aceitável para o volume de um salão) e faz o buffer valer sob corrida. A constraint continua como rede de segurança: se algo escapar do lock, o erro `23P01` vira "horário acabou de ser ocupado". `tests/db/concurrency.test.ts` dispara reservas simultâneas no mesmo horário e confere que só uma passa.

### 2. Tempo: `timestamptz` no banco, fuso só na borda

Todo instante é `timestamptz` (UTC no banco). O horário de funcionamento é guardado como hora local (`time`), combinado com o fuso do negócio (`businesses.timezone`, validado por trigger). A conversão para o fuso acontece só na borda: na disponibilidade e na formatação dos e-mails.

A disponibilidade é uma função pura, `lib/availability.ts`, sem acesso a banco nem relógio do sistema. `lib/availability.test.ts` cobre a virada de dia, o intervalo entre atendimentos, a antecedência mínima, serviço mais longo que a janela livre e a mudança de horário de verão.

**Trade-off:** "09:00 local" vira um instante UTC diferente em dias de mudança de horário. É o comportamento certo para o cliente, mas exige teste de borda, que está coberto.

### 3. Worker como serviço e fila de jobs no próprio Postgres

Os e-mails não são enviados dentro da transação da reserva. O trigger `bookings_enqueue_jobs` insere `send_confirmation` (na hora) e `send_reminder` (24 h antes) na tabela `jobs` **na mesma transação** do insert da reserva: a reserva e os jobs existem juntos ou não existem.

O serviço `worker` do compose roda `runWorker` em loop. Ele consome com `claim_jobs`, que usa `FOR UPDATE SKIP LOCKED`, então dois workers nunca pegam o mesmo job. Uma falha agenda nova tentativa com backoff exponencial (`min(2^n × 30 s, 1 h)`, em `public.fail_job`, espelhado em `lib/jobs/backoff.ts`). Depois de 5 tentativas o job morre.

**Garantia:** at-least-once com idempotência. O `idempotency_key` do job vai ao Resend como chave de idempotência, então um reenvio do mesmo job é descartado pelo provedor.

**Limitação conhecida:** o lock de um job expira após 5 minutos. Um worker que morre depois de enviar o e-mail e antes de marcar o job como concluído pode reenviar. A proteção é a chave de idempotência no provedor; o `ConsoleMailer` (padrão sem `RESEND_API_KEY`) só loga e não tem essa proteção.

**Trade-off da fila no banco:** não há broker externo para operar, e a fila fica transacional com a reserva. Em troca, o throughput é o do Postgres, o que sobra para uma agenda de salão.

### 4. Multi-tenant com RLS por papel (`SET LOCAL ROLE` + `app.user_id`)

Em vez de `auth.uid()` e dos papéis `anon`/`authenticated` de um provedor gerenciado, o app conecta sempre como `agendei_app`, um papel **sem privilégio nenhum sozinho** (falha fechada). Cada operação roda numa transação que faz `SET LOCAL ROLE` para o papel certo e `set_config('app.user_id', ...)` para o dono (`lib/db/client.ts`):

- `withAnon(fn)`: página pública (`agendei_anon`), com colunas explícitas e só as funções públicas.
- `withOwner(userId, fn)`: painel (`agendei_owner`), com as policies de RLS que comparam o negócio com `app.current_user_id()`.
- `withStaff(userId, fn)`: painel do profissional (`agendei_staff`). A RLS só deixa ver e alterar o que é do profissional ligado à conta (própria agenda, próprios bloqueios, próprio horário, sem e-mail de cliente, sem `owner_id`). Migration `0009_staff_accounts.sql`; `tests/db/staff-accounts.test.ts` prova o isolamento pelo papel.
- `withWorker(fn)`: fila e ações por token (`agendei_worker`), depois que o servidor verificou a assinatura.

`set_config(..., true)` e `SET LOCAL` duram só até o fim da transação, então a conexão volta ao pool sem papel nem usuário.

**Trade-off:** a regra de isolamento fica no banco e é testável com o próprio Postgres, mas cada chamada passa por uma transação com troca de papel. `tests/db/rls.test.ts` prova que o dono A não lê, altera, apaga nem insere nada no negócio do dono B, e que sem `SET ROLE` nada é acessível.

#### Autenticação própria

Sem um provedor de autenticação externo, a conta e a sessão são do próprio app:

- Senha com **argon2id** (`@node-rs/argon2`, `lib/auth/password.ts`). Login e cadastro têm limite de tentativas por e-mail, em memória por processo.
- Sessão: um token aleatório de 32 bytes vai num cookie `httpOnly`; o banco guarda só o **sha256** do token. Validade de 30 dias, renovada a cada uso (no máximo uma vez por minuto).
- A resposta de login é a mesma para e-mail inexistente e senha errada, e o servidor gasta o tempo do argon2 nos dois casos.

### 5. Tempo real com `pg_notify` e SSE

Um trigger em `bookings` faz `NOTIFY booking_changes` com **só ids** (`op`, `id`, `business_id`). Nenhum dado de cliente sai do banco pelo canal. O servidor mantém uma conexão de `LISTEN` por processo (`lib/realtime/booking-hub.ts`) e distribui os eventos para os streams SSE abertos (`/api/painel/agenda/stream`). O negócio vem da sessão do dono, nunca de um parâmetro do cliente. Quem recebe o evento busca os dados em `/api/painel/agenda/bookings`.

Ao (re)conectar, o stream manda `ready`, e a agenda ressincroniza. Um erro na ressincronização é tentado de novo com backoff.

**Limitação:** o hub e os streams vivem na memória de **um processo**. O `NOTIFY` não é guardado: um evento que acontece enquanto a conexão de `LISTEN` cai se perde, e é a ressincronização ao reconectar que cobre a tela. Com mais de uma réplica do app, cada processo recebe as notificações (todas as conexões que escutam recebem), mas isso não é testado no MVP. Escalar horizontalmente exige validar esse caminho antes.

**Trade-off frente a um Realtime gerenciado:** o Realtime aplicava o RLS a cada evento. Aqui o filtro é a sessão no servidor, e o canal não leva dado nenhum: é mais simples de auditar, com a limitação de um processo acima.

### 6. Analytics próprio, sem cookie e sem IP guardado

O desempenho da página (visitas, cliques, funil e receita) é medido no nosso Postgres, sem serviço de terceiros e sem cookie de rastreio. O identificador do visitante é um HMAC do dia, do slug, do IP e do user agent, que muda todo dia; IP e user agent não são gravados em banco nem em log. Por isso a coleta não precisa de aviso de cookies (LGPD). Detalhes em `docs/PLANO.md` (E5) e `lib/analytics/`.

### Por que saímos do Supabase

O Supabase cobria banco, auth, realtime e cron, mas amarrava o projeto a um provedor e a um cron que dependia de extensões gerenciadas. Com Postgres puro, o mesmo modelo de segurança (RLS, constraints, fila) roda num `docker compose up` em qualquer servidor. Os detalhes da migração estão em [`docs/MIGRACAO-POSTGRES.md`](docs/MIGRACAO-POSTGRES.md).

## Testes

| Suíte | Comando | O que prova |
|---|---|---|
| Unidade | `pnpm test` | Disponibilidade (DST, virada de dia, intervalo, antecedência, serviço longo), backoff, token HMAC (assinatura, adulteração, validade), validação de cadastro e login, limite de tentativas, formatação de datas e e-mails, slugs, conversão das linhas do tempo real |
| Integração | `pnpm test:db` | Banco de dev (`pnpm db:up`): RLS entre donos e papéis (`agendei_anon`, `agendei_owner`, falha fechada sem `SET ROLE`); concorrência de reservas; `create_booking` (regras, fuso, buffer, constraint); fila (`SKIP LOCKED`, retry, backoff, morte, lock expirado, idempotência); cancelar e remarcar; autenticação (contas, sessões, expiração); `pg_notify` sem dados de cliente; hub do `LISTEN`; painel (onboarding, isolamento entre donos, cadastros, agenda); seed de demonstração (duas execuções, sem duplicar nada); migrador (reexecução, checksum, lock) |
| E2E | `pnpm test:e2e` | Dono cadastra a conta em `/cadastro` e faz o onboarding até o primeiro serviço, profissional e horário; cliente reserva na página pública (celular), para um profissional específico e para qualquer um; conflito de horário; agenda recebe a reserva por SSE sem recarregar e a remove ao cancelar; reconexão do stream; cancelar pelo link do e-mail; conta de demonstração; rota `/api/health` |

O CI roda tudo isso: `check` (lint, typecheck, unidade), `integration` (Postgres 17 de serviço, testes de banco e E2E) e `docker` (build da imagem, a stack de produção de pé com `DOMAIN=localhost`, seed de demo, uma reserva por SQL processada pelo worker, e a página pública pelo Caddy).

## Rodando localmente

Requisitos: Node 24, pnpm e Docker.

```bash
pnpm install
cp .env.example .env.local
pnpm db:up           # Postgres 17 de dev em 127.0.0.1:5433 (compose.dev.yml)
pnpm db:reset        # só dev: recria o banco, aplica as migrations e db/seed.sql
pnpm dev             # http://localhost:3000
pnpm worker          # em outro terminal: fila de jobs e e-mails (Ctrl+C para parar)
```

Contas do `db/seed.sql`: `demo@agendei.app` / `demo-local-123` (dono, negócio `navalha-do-odair`, com reservas) e `profissional@agendei.app` / `demo-local-123` (o Odair, profissional do mesmo negócio, para entrar em `/profissional`).

Testes de banco: `pnpm test:db` (precisa do `pnpm db:up`; roda o migrador antes). E2E: `pnpm exec playwright install chromium` na primeira vez, depois `pnpm test:e2e`. O E2E sobe o app com `pnpm build && pnpm start` na porta 3000 (`E2E_PORT` troca a porta).

### Scripts

| Script | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento do Next.js |
| `pnpm build` / `pnpm start` | Build de produção (`output: "standalone"`) e servidor Node |
| `pnpm build:scripts` | Empacota `migrate`, `worker` e `seed-demo` em `dist/*.mjs` (usado pela imagem) |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Gera os tipos de rota do Next e roda `tsc --noEmit` |
| `pnpm test` | Testes de unidade (Vitest) |
| `pnpm test:db` | Testes de integração do banco (roda o migrador antes) |
| `pnpm test:e2e` | Testes E2E com Playwright (Chromium, viewport de celular na página pública) |
| `pnpm db:up` / `pnpm db:down` | Sobe e para o Postgres de dev (`compose.dev.yml`, porta 5433). O volume é mantido |
| `pnpm db:migrate` | Aplica as migrations pendentes em `db/migrations/` (cria o banco se faltar; recusa migration já aplicada que mudou) |
| `pnpm db:reset` | **Só dev.** Derruba e recria o banco, migra e roda `db/seed.sql` |
| `pnpm db:seed` | Roda `db/seed.sql` no banco atual (idempotente) |
| `pnpm worker` / `pnpm worker:once` | Worker da fila em loop, ou uma passada e sai |
| `pnpm seed:demo` | Cria ou atualiza a conta demo e o negócio `navalha-do-odair`, com a agenda de hoje, da semana atual e da seguinte. Idempotente. Usa `DATABASE_ADMIN_URL`. Com `SEED_DEMO_PHOTOS=1` gera as imagens (logo, equipe, capas e banner, em SVG convertido); com `SEED_DEMO_ANALYTICS=1`, 90 dias de desempenho |

### Variáveis de ambiente

O `.env.example` (dev) e o `.env.production.example` (servidor) trazem todas, com comentários. As principais:

| Variável | Uso |
|---|---|
| `DATABASE_URL` | Conexão do app e do worker, como `agendei_app` (sem privilégio sozinho) |
| `DATABASE_ADMIN_URL` | Superusuário, só para migrar e seedar. Nunca usado pelo app |
| `APP_DB_PASSWORD` | Senha de `agendei_app`, definida pelo migrador |
| `APP_URL` | Origem pública, usada nos links dos e-mails |
| `BOOKING_TOKEN_SECRET` | Assina os links de cancelar/remarcar (obrigatório em produção) |
| `ANALYTICS_SECRET` | Identificador de visitante do Desempenho (obrigatório em produção) |
| `DEMO_OWNER_EMAIL`, `DEMO_OWNER_PASSWORD` | Conta de demonstração (o botão em `/login` aparece só com as duas) |
| `DEMO_STAFF_EMAIL`, `DEMO_STAFF_PASSWORD` | Conta de demonstração do profissional (botão em `/login` e o Odair ligado a ela; vazias em produção por padrão) |
| `RESEND_API_KEY`, `EMAIL_FROM` | E-mail real. Vazias: o worker só loga os e-mails |

## Produção

Um servidor com Docker e o plugin compose, portas 80 e 443 abertas e o DNS do domínio apontando para ele:

```bash
git clone <repositório> agendei && cd agendei
cp .env.production.example .env     # preencha DOMAIN, APP_URL e os segredos
docker compose up -d
```

O `compose.yml` sobe o Postgres 17, o `migrate` (aplica as migrations e sai), o `app` (Next.js, `node server.js`), o `worker` (a fila) e o `caddy` (HTTPS automático). Atualizar é `git pull && docker compose up -d --build`; as migrations rodam sozinhas. Backup, restauração, Resend e problemas comuns estão em [`docs/DEPLOY.md`](docs/DEPLOY.md).

A imagem é uma só: `Dockerfile` multi-stage com Node 24, pnpm via corepack, usuário não-root e `HEALTHCHECK`. O compose escolhe o comando de cada serviço (`node server.js`, `node dist/migrate.mjs`, `node dist/worker.mjs`).

## Estrutura

```
app/                   rotas (App Router): páginas, actions, /api/health, /api/painel/agenda/*
components/            UI (agenda, reserva, painel)
lib/                   regras de domínio como funções puras + testes (*.test.ts)
lib/auth/              senha (argon2id), sessões com hash, limite de tentativas
lib/db/                acesso ao Postgres (withAnon, withOwner, withWorker)
lib/jobs/              fila: worker, backoff, handlers de e-mail
lib/realtime/          hub do LISTEN e consultas da agenda
lib/email/             mailer (Resend ou console) e formatação
emails/                templates de e-mail (React Email)
db/migrations/         migrations SQL (nunca editar uma já aplicada)
db/seed.sql            dados de dev
scripts/               migrate, worker, seed-demo
tests/db/              testes de integração (banco)
tests/e2e/             testes E2E (Playwright)
docs/                  escopo, plano, migração, deploy e GIF
Dockerfile, compose.yml, Caddyfile, .dockerignore
```

## Próximos passos

Fora do MVP (de [`docs/ESCOPO.md`](docs/ESCOPO.md)):

- Lembrete por WhatsApp (API oficial da Meta)
- Pagamento antecipado ou sinal (Stripe ou Mercado Pago, Pix)
- Lista de espera quando o dia está lotado
- Métricas para o dono: taxa de faltas, horários de pico, faturamento
- Sincronização com o Google Agenda

Limitações conhecidas (e o que faria para resolver):

- **E-mail só em log sem `RESEND_API_KEY`.** Ligar o Resend em [`docs/DEPLOY.md`](docs/DEPLOY.md), seção 7.
- **Tempo real em um processo.** Hub e streams na memória; um evento durante a queda do `LISTEN` se perde (a agenda ressincroniza). Escalar pede validar esse caminho.
- **Lock de job expirado pode reenviar.** A proteção é a chave de idempotência no provedor.
- **Um negócio por dono** (índice único em `businesses.owner_id`), suficiente para o MVP.
- **Sem limite de taxa na página pública.** Um bot pode encher a agenda; o caminho é Turnstile ou rate limit na função de reserva.
- **Design** em revisão: a UI foi preservada nesta migração e vai mudar depois.

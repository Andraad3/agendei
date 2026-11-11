# Agendei

[![CI](https://github.com/andraad3/agendei/actions/workflows/ci.yml/badge.svg)](https://github.com/andraad3/agendei/actions/workflows/ci.yml)

> O repositório é privado: o badge de CI só aparece para quem tem acesso ao repositório.

Agendamento online para pequenos negócios que vivem de horário marcado (barbearia, salão, estúdio, quadra, consultório): uma página pública de reservas, uma agenda que atualiza em tempo real e lembretes automáticos, sem reservas duplicadas.

**Demo:** <!-- TODO: trocar `https://<preencher-após-deploy>` pela URL de produção depois do deploy (docs/DEPLOY.md, seção 2). --> `https://<preencher-após-deploy>`

- Página pública de exemplo: `/barbearia-do-ze`
- Painel: em `/login`, use o botão **Entrar com a conta de demonstração**. Ele entra direto na agenda. A senha fica só no servidor, então ela não aparece aqui.

## O problema

Esses negócios ainda marcam pelo WhatsApp. O dono perde tempo respondendo, marca dois clientes no mesmo horário e sofre com faltas porque ninguém lembra o cliente. O Agendei dá a cada negócio um link de reservas (que o dono compartilha no Instagram), uma agenda que mostra as reservas assim que entram e lembretes com link para cancelar ou remarcar. O escopo completo está em [`docs/ESCOPO.md`](docs/ESCOPO.md).

![Agenda em tempo real: uma reserva feita pela página pública aparece na agenda aberta, sem recarregar](docs/agenda-tempo-real.gif)

## Arquitetura

```mermaid
flowchart LR
  subgraph Navegador
    CLI["Cliente\npágina pública /[slug]"]
    DONO["Dono\npainel /painel/agenda"]
  end

  subgraph Vercel["Vercel · Next.js App Router"]
    APP["Server Components\ne Server Actions"]
    ROTA["POST /api/cron/jobs\nBearer CRON_SECRET"]
  end

  subgraph Supabase
    API["API (PostgREST)\nRLS + RPCs security definer"]
    PG[("Postgres\nEXCLUDE gist · advisory lock")]
    AUTH["Auth\nmagic link · senha da demo"]
    RT["Realtime\npostgres_changes"]
    JOBS[("jobs\nFOR UPDATE SKIP LOCKED")]
    CRON["pg_cron\n* * * * *"]
    NET["pg_net\nHTTP POST"]
    VAULT["Vault\nagendei_app_url\nagendei_cron_secret"]
  end

  MAILER["Mailer\nConsole hoje · Resend depois"]

  CLI -- "create_booking (RPC)" --> API
  DONO -- "sessão do dono (RLS)" --> API
  APP --> AUTH
  APP --> API
  API --> PG
  PG -- "trigger: outbox na mesma transação" --> JOBS
  DONO -- "WebSocket com o JWT do dono" --> RT
  PG -. "mudanças em bookings" .-> RT
  CRON --> NET
  VAULT -. "lido por trigger_jobs_worker()" .-> NET
  NET -- "POST" --> ROTA
  ROTA -- "runOnce (lote de 20)" --> JOBS
  ROTA --> MAILER
```

Fluxo de uma reserva: o cliente chama a RPC `create_booking`, que valida tudo e insere a reserva. Na mesma transação, um trigger enfileira a confirmação e o lembrete na tabela `jobs`. A cada minuto, o pg_cron chama a rota, que consome a fila. A agenda do dono recebe o `INSERT` pelo Realtime, filtrado pelo RLS.

## Decisões técnicas

### 1. Sem sobreposição: constraint no banco e lock por profissional

Duas reservas confirmadas do mesmo profissional não podem se sobrepor. A garantia final é uma constraint de exclusão no Postgres:

```sql
constraint bookings_no_overlap
  exclude using gist (staff_id with =, period with &&) where (status = 'confirmed')
```

**Trade-off:** o intervalo entre atendimentos (buffer) não cabe nessa constraint sem guardar o período expandido. Então o período guardado é só o atendimento, e o buffer é checado na RPC (`_check_booking_slot`) sob um `pg_advisory_xact_lock` por profissional. O lock serializa as reservas do mesmo profissional (aceitável para o volume de um salão) e faz o buffer valer sob corrida. A constraint continua como rede de segurança: se algo escapar do lock, o erro `23P01` vira "horário acabou de ser ocupado". O teste `tests/integration/concurrency.test.ts` dispara 20 reservas simultâneas no mesmo horário e confere que exatamente uma passa.

### 2. Tempo: `timestamptz` no banco, fuso só na borda

Todo instante é `timestamptz` (UTC no banco). O horário de funcionamento é guardado como hora local (`time`), combinado com o fuso do negócio (`businesses.timezone`, validado por trigger contra `pg_timezone_names`). A conversão para o fuso acontece só na borda: na disponibilidade e na formatação dos e-mails.

A disponibilidade é uma função pura, `lib/availability.ts`, sem acesso a banco nem relógio do sistema. Os testes em `lib/availability.test.ts` cobrem a virada de dia, o intervalo entre atendimentos, a antecedência mínima, serviço mais longo que a janela livre e a mudança de horário de verão (por exemplo, 09:00 local em Nova York vira 13:00 UTC no dia do DST e 14:00 UTC no dia anterior).

**Trade-off:** "09:00 local" vira um instante UTC diferente em dias de mudança de horário. Isso é o comportamento certo para o cliente, mas exige teste de borda, que está coberto.

### 3. Fila de jobs no próprio Postgres (outbox)

Os e-mails não são enviados dentro da transação da reserva. O trigger `enqueue_booking_jobs` insere `send_confirmation` (na hora) e `send_reminder` (24 h antes) na tabela `jobs` **na mesma transação** do insert da reserva: a reserva e os jobs existem juntos ou não existem.

O worker consome com `claim_jobs`, que usa `FOR UPDATE SKIP LOCKED`, então dois workers nunca pegam o mesmo job. Uma falha agenda nova tentativa com backoff exponencial (`min(2^n × 30 s, 1 h)`, em `public.fail_job` e espelhado em `lib/jobs/backoff.ts`). Depois de 5 tentativas o job morre (`failed_at`).

**Garantia:** at-least-once com idempotência. O `idempotency_key` do job é repassado ao Resend como chave de idempotência, então um reenvio do mesmo job é descartado pelo provedor.

**Limitação conhecida:** o lock de um job expira após 5 minutos. Um job que demora mais que isso, ou um worker que morre depois de enviar o e-mail e antes de marcar o job como concluído, pode ser reprocessado. A proteção contra e-mail duplicado é a chave de idempotência no provedor; o `ConsoleMailer` (hoje em produção) só loga, então não tem essa proteção. O teste `tests/integration/jobs.test.ts` cobre os dois casos.

**Trade-off da frequência:** o pg_cron roda de minuto em minuto, então um e-mail de confirmação pode demorar até um minuto para sair. Para lembrete 24 h antes, isso não importa.

### 4. Multi-tenant com RLS, RPCs `security definer` e token HMAC

- **RLS:** o dono acessa só o próprio negócio (políticas `*_owner_all`). A página pública lê só os dados públicos e ativos (`*_public_read`); colunas como `owner_id` e o e-mail do profissional não são expostas ao `anon`.
- **RPCs `security definer`** com `search_path = ''` e grants mínimos. `create_booking` é executável por `anon` e `authenticated`; `cancel_booking`, `reschedule_booking` e `get_booking_for_manage` só por `service_role`. A fila (`claim_jobs`, `complete_job`, `fail_job`) também só pelo `service_role`.
- **Cancelar e remarcar sem login:** o link do e-mail leva um token HMAC-SHA256 (`lib/booking-token.ts`) com validade até o início do atendimento. O servidor verifica a assinatura antes de chamar a RPC com `service_role`. Conhecer o id da reserva não basta.

**Trade-off:** colocar a regra de reserva em SQL deixa a garantia no banco e testável com o próprio Postgres, mas mudar essa regra exige migration, não só código TypeScript. Os testes de RLS (`tests/integration/rls.test.ts`) provam que o dono A não lê, altera, apaga nem insere nada no negócio do dono B.

### 5. Realtime respeitando o RLS

A agenda assina `postgres_changes` em `bookings`. O Realtime aplica o RLS a cada evento, então o canal precisa levar o JWT do dono: o cliente faz `realtime.setAuth(token)` antes de assinar, e nunca assina sem sessão. Os eventos de `INSERT` e `UPDATE` são filtrados por `business_id`.

O `DELETE` não leva filtro: o Realtime rejeita filtro em `DELETE` (a assinatura inteira falha). Sem filtro, o evento traz só o `old`, e o RLS só entrega as linhas do próprio dono. A agenda aplica a remoção pelo `id`, e um id desconhecido é um no-op. Ao voltar para a aba, a agenda ressincroniza, e o token renovado vai para o canal. Os testes em `tests/integration/realtime.test.ts` provam que o dono A recebe os eventos do próprio negócio e que o dono B não recebe nada do negócio de A.

### Por que pg_cron e não Vercel Cron

O worker fica no mesmo lugar da fila (o Supabase), e o disparo não depende do plano da Vercel nem de um processo sempre ligado. O custo: o disparo depende de `pg_cron` e `pg_net`, de dois segredos no Vault e de uma granularidade de um minuto. A rota responde em no máximo 60 s, o limite do plano Hobby. O detalhamento está em [`docs/DEPLOY.md`](docs/DEPLOY.md) e na migration `supabase/migrations/20261111000400_cron_worker.sql`.

## Testes

| Suíte | Comando | O que prova |
|---|---|---|
| Unidade | `pnpm test` | Disponibilidade (DST, virada de dia, intervalo, antecedência, serviço longo), backoff, token HMAC (assinatura, adulteração, validade), autorização do cron (Bearer em tempo constante, sem `CRON_SECRET` sempre 401), formatação de datas e e-mails, slugs, conversão das linhas do Realtime |
| Integração | `pnpm test:db` | Banco novo (Postgres 17, `pnpm db:up`): RLS entre donos e papéis (`agendei_anon`, `agendei_owner`, falha fechada sem `SET ROLE`); concorrência (20 reservas, 1 confirmada); `create_booking` (regras, fuso, buffer, constraint); `get_busy_intervals`; fila (`SKIP LOCKED`, retry, backoff, morte, lock expirado, idempotência); cancelar e remarcar; autenticação (contas, sessões, expiração); `pg_notify` sem dados de cliente; migrador (reexecução, checksum, lock). Ainda não cobre o app (server actions e disponibilidade do Supabase entram na fase P1) |
| E2E | `pnpm test:e2e` | Dono faz o onboarding até o primeiro serviço; cliente reserva na página pública (celular); conflito de horário; cancelar pelo link do e-mail; agenda recebe a reserva sem recarregar; conta de demonstração entra no painel |

Os testes de integração (`pnpm test:db`) precisam do Postgres de dev no ar (`pnpm db:up`). O E2E ainda precisa do Supabase local (`pnpm db:start`) até a fase P1.

## Rodando localmente

Requisitos: Node 24, pnpm e Docker.

> **Migração em andamento (fase P0).** O Agendei está saindo do Supabase para Postgres puro com Docker Compose (ver [`docs/MIGRACAO-POSTGRES.md`](docs/MIGRACAO-POSTGRES.md)). O banco novo já existe em `db/migrations/` e roda com `pnpm db:up`, na porta 5433 (não colide com o Supabase local). **O app ainda usa o Supabase até as fases P1 e P2**, então o `pnpm dev` abaixo continua pedindo o `pnpm db:start`.

```bash
pnpm install
cp .env.example .env.local
pnpm db:up           # Postgres 17 de dev em 127.0.0.1:5433 (novo)
pnpm db:reset        # só dev: recria o banco novo, aplica as migrations e a demo (db/seed.sql)
pnpm test:db         # testes do banco novo
pnpm db:start        # Supabase local, ainda necessário para o app (até a P1)
pnpm dev             # http://localhost:3000
```

Conta de demonstração do banco novo: `demo@agendei.app` / `demo-local-123`.

| Script | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento do Next.js |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Gera os tipos de rota do Next e roda `tsc --noEmit` |
| `pnpm test` | Testes de unidade (Vitest) |
| `pnpm db:up` / `db:down` | Sobe e para o Postgres de dev (`compose.dev.yml`, porta 5433). O volume é mantido |
| `pnpm db:migrate` | Aplica as migrations pendentes em `db/migrations/` (cria o banco se faltar; recusa migration já aplicada que mudou) |
| `pnpm db:reset` | **Só dev.** Derruba e recria o banco, migra e roda `db/seed.sql` |
| `pnpm db:seed` | Roda `db/seed.sql` (demo) no banco atual. Idempotente |
| `pnpm test:db` | Testes de integração do banco novo (exige `pnpm db:up`; roda o migrador antes) |
| `pnpm test:e2e` | Testes E2E com Playwright (Chromium; a página pública roda em viewport de celular). Faz `build` + `start` em `localhost:3000`. Na primeira vez, rode `pnpm exec playwright install chromium` |
| `pnpm db:start` / `db:stop` / `db:status` | Supabase local via CLI (até a fase P1) |
| `pnpm db:types` | Regera `lib/db/types.ts` a partir do banco local (rodar após mudar uma migration) |
| `pnpm worker` | Worker da fila em loop (uso local; em produção quem consome é a rota `/api/cron/jobs`). `Ctrl+C` para parar |
| `pnpm worker:once` | Uma passada do worker e sai |
| `pnpm seed:demo` | Cria ou atualiza o dono demo e o negócio `barbearia-do-ze`, com reservas relativas a hoje. Idempotente. Lê `DEMO_OWNER_EMAIL` e `DEMO_OWNER_PASSWORD` |
| `pnpm exec tsx scripts/record-gif.ts` | Regera `docs/agenda-tempo-real.gif` (precisa do app no ar e do ffmpeg). Não roda no `test:e2e` |

### Variáveis de ambiente

O `.env.example` traz todas, com comentários. As principais:

| Variável | Uso |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Cliente do Supabase (padrão: o Supabase local) |
| `SUPABASE_SECRET_KEY` | Só no servidor (admin API e scripts) |
| `DATABASE_URL` | Conexão do app e do worker (`agendei_app`; padrão de dev em `.env.example`) |
| `DATABASE_ADMIN_URL` | Superusuário, só para migrar e seedar (padrão: `postgres` em 127.0.0.1:5433) |
| `APP_DB_PASSWORD` | Senha de `agendei_app`, definida pelo migrador |
| `APP_URL` | Origem pública, usada nos links dos e-mails |
| `BOOKING_TOKEN_SECRET` | Assina os links de cancelar/remarcar (obrigatório em produção) |
| `CRON_SECRET` | Autentica o `POST /api/cron/jobs` (o mesmo valor vai ao Vault) |
| `DEMO_OWNER_EMAIL`, `DEMO_OWNER_PASSWORD` | Conta de demonstração (o botão aparece em `/login` só com as duas) |
| `RESEND_API_KEY`, `EMAIL_FROM` | E-mail real. Vazias: os e-mails só são logados |

## Deploy

O passo a passo está em [`docs/DEPLOY.md`](docs/DEPLOY.md): Supabase Cloud (`sa-east-1`), Vault e Realtime; Vercel (variáveis, `DATABASE_URL` pelo pooler de transação); checagens do cron; seed da demo; rollback; e como ligar o Resend.

## Estrutura

```
app/                   rotas (Next.js App Router), incluindo app/api/cron/jobs
components/            UI (agenda, reserva, painel)
lib/                   regras de domínio como funções puras + testes (*.test.ts)
lib/db/                tipos do banco (gerados) e acesso
lib/jobs/              fila: worker, backoff, handlers de e-mail
emails/                templates de e-mail (React Email)
scripts/               worker, seed de demonstração e geração do GIF
supabase/migrations/   migrations SQL (nunca editar uma já aplicada)
tests/                 integração (banco), E2E (Playwright) e helpers
docs/                  escopo, plano, deploy e GIF
```

## Próximos passos

Fora do MVP (de [`docs/ESCOPO.md`](docs/ESCOPO.md)):

- Lembrete por WhatsApp (API oficial da Meta)
- Pagamento antecipado ou sinal (Stripe ou Mercado Pago, Pix)
- Lista de espera quando o dia está lotado
- Métricas para o dono: taxa de faltas, horários de pico, faturamento
- Sincronização com o Google Agenda

Limitações conhecidas (e o que faria para resolver):

- **E-mail só em log em produção.** Ligar o Resend (seção *Como ligar o Resend* em `docs/DEPLOY.md`). Antes, tratar as reservas demo, que usam o domínio `@demo.agendei.app`.
- **Lock de job expirado pode reprocessar.** A proteção é a chave de idempotência no provedor. Para jobs longos, aumentar o lock timeout ou dividir o envio.
- **Assinatura do Realtime sem nova tentativa automática.** Se a primeira assinatura falhar, a agenda mostra "reconectando…" até o canal voltar sozinho ou até a aba ser reaberta. Um reconnect com backoff no hook resolveria.
- **Um negócio por dono** (índice único em `businesses.owner_id`), suficiente para o MVP.
- **Sem limite de taxa na página pública.** Um bot pode encher a agenda; o caminho é Turnstile ou rate limit na RPC.
- **Preview da Vercel** não tem banco próprio por padrão; ver o aviso em `docs/DEPLOY.md`.

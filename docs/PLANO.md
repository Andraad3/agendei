# Agendei: plano de tarefas

> **Registro do plano original (com Supabase).** Desde a migração para Postgres puro, valem as decisões de [`MIGRACAO-POSTGRES.md`](MIGRACAO-POSTGRES.md). As fases abaixo foram concluídas com essas mudanças.

Cada tarefa vira **uma worktree no Orca, com um agente**. As tarefas da mesma fase podem rodar em paralelo; uma fase só começa depois que a anterior foi mergeada na `main`.

```
Fase 0   T0 Fundação
            │
Fase 1   T1 Banco (schema, constraints, RLS)
            │
Fase 2   ┌──────────────┬──────────────┬──────────────┐
         T2 Disponib.   T3 Painel      T4 Reserva     T5 Jobs + e-mail
         └──────────────┴──────┬───────┴──────────────┘
Fase 3               ┌─────────┴─────────┐
                     T6 Tempo real        T7 Cancelar/remarcar
                     └─────────┬─────────┘
Fase 4                T8 Testes E2E + CI completo
                               │
Fase 5                T9 Deploy + README final
```

Como disparar uma tarefa (de dentro de `~/Projects/agendei`):

```bash
orca-ide worktree create --name t2-disponibilidade --no-parent --agent claude \
  --prompt "Leia docs/ESCOPO.md e docs/PLANO.md e execute a tarefa T2." --json
```

---

## Fase 0

### T0: Fundação
- Criar o app Next.js (TypeScript, Tailwind, ESLint, App Router) com pnpm
- Postgres local via Docker Compose (`compose.dev.yml`), migrations SQL, `.env.example`
- Vitest configurado, com um teste de exemplo
- Pastas: `app/`, `lib/` (domínio puro), `lib/db/`, `db/migrations/`, `tests/`
- GitHub Actions: lint + typecheck + testes de unidade
- **Pronto quando:** `pnpm dev`, `pnpm test` e o CI passam.

## Fase 1

### T1: Banco de dados
- Migrations com todas as tabelas de `ESCOPO.md`
- `btree_gist` + constraint `EXCLUDE` em `bookings`
- Políticas de RLS: o dono só acessa o próprio negócio; o público só lê os dados da página do negócio e cria reservas via RPC
- Função RPC `create_booking(...)` (`security definer`) que valida o serviço, o profissional e o horário de funcionamento e insere; a violação da constraint vira um erro amigável ("horário acabou de ser ocupado")
- Tipos TypeScript das linhas escritos à mão em `lib/db/` (sem geração)
- Seed com um negócio de demonstração
- **Testes:** integração de RLS (o dono A não lê nada do B) e **o teste de concorrência** (20 chamadas simultâneas, exatamente 1 sucesso)

## Fase 2 (paralela)

### T2: Cálculo de disponibilidade
- Função pura em `lib/availability.ts`: recebe o horário de funcionamento, os bloqueios, as reservas existentes, a duração, o intervalo, a antecedência, o fuso e o dia, e devolve os slots livres em UTC
- Opção "qualquer profissional" (união dos slots, guardando quem atende cada um)
- **Testes:** mudança de horário de verão, virada de dia, intervalo, antecedência, serviço mais longo que a janela livre
- Endpoint ou Server Action que busca os dados no banco e chama a função

### T3: Painel do dono
- Login com e-mail e senha, onboarding (nome, slug, fuso)
- CRUD de serviços, profissionais, horários de funcionamento e bloqueios
- Agenda (dia e semana) só com leitura por enquanto; o tempo real fica para a T6
- Validação com Zod e Server Actions

### T4: Página pública de reserva
- `/[slug]`: escolher o serviço, depois o profissional, depois o dia e o horário (usando a T2) e por fim os dados do cliente
- Chama a RPC `create_booking`; trata o conflito voltando ao seletor com os horários atualizados
- Tela de confirmação; enfileira um job `send_confirmation`
- Mobile-first: é o dono que vai compartilhar o link no Instagram

### T5: Fila de jobs + e-mails
- `lib/jobs/`: `enqueue()`, worker com `FOR UPDATE SKIP LOCKED`, tentativas extras com backoff exponencial, `idempotency_key`
- Handlers `send_confirmation` e `send_reminder` (agendado para 24h antes)
- Templates com React Email, envio via Resend (no ambiente de dev, só log)
- **Testes:** dois workers em paralelo não pegam o mesmo job; uma falha gera nova tentativa; o lembrete não duplica

## Fase 3 (paralela)

### T6: Agenda em tempo real
- Ouvir `bookings` (NOTIFY/LISTEN e SSE), filtrando pelo `business_id`
- Uma reserva nova ou cancelada aparece ou some na agenda sem recarregar a página, com um destaque visual
- Reconexão e ressincronização ao voltar para a aba

### T7: Cancelar e remarcar pelo cliente
- Token assinado (HMAC) e com validade no link do e-mail
- `/reserva/[token]`: ver, cancelar ou remarcar (reaproveitando o seletor da T4)
- Respeitar `cancel_notice_minutes`; cancelar remove o lembrete pendente

## Fase 4

### T8: Testes E2E + CI completo
- Playwright: fluxo do dono (onboarding até o serviço), fluxo do cliente (reserva até a confirmação), conflito de horário
- CI sobe um Postgres de serviço e roda os testes de integração e E2E
- Badge de CI no README

## Fase 5

### T9: Deploy + README final
- Docker Compose num servidor próprio (Caddy, Postgres, app, worker), variáveis em `.env`
- Negócio de demonstração público e conta de demo para o painel
- README: problema, diagrama de arquitetura, as 5 decisões técnicas e seus trade-offs, GIF da agenda em tempo real, como rodar localmente e próximos passos

## Fase 6 (pós-MVP, sequencial) ✅ (concluída)

Workers Haiku no Orca, um por etapa, cada um a partir da `main` com a etapa anterior mergeada. Migrations reservadas: E1 `0009`, E2 `0010`, E3 `0011`.

### E1: Painel do profissional ✅ (concluída)
- Migration `0009_staff_accounts.sql`: `staff.user_id`, convites (`staff_invites`, só o hash do token), papel `agendei_staff` com RLS (própria linha, próprias reservas, próprios horários, CRUD dos próprios bloqueios)
- `withStaff()` em `lib/db/client.ts`; convite por e-mail (job `send_staff_invite`) e link copiável; aceitar em `/convite/[token]`
- `/profissional`: agenda própria (dia/semana, SSE), bloqueios próprios, horários só leitura; login redireciona pelo papel
- Testes de banco de isolamento entre profissionais; E2E convite → senha → agenda própria → bloqueio

### E2: Fotos de perfil (Cloudflare R2) ✅ (concluída)
- `lib/storage/` com drivers `r2` (S3 API) e `local`; processamento com `sharp` (WebP, sem EXIF)
- Migration `0010_profile_photos.sql`: `businesses.photo_key`, `staff.photo_key`; job `delete_object`
- Upload em Configurações, Profissionais e no painel do profissional; `Avatar` com foto e fallback de iniciais

### E3: Fotos dos serviços ✅ (concluída)
- Migration `0011_service_photos.sql`: `service_photos` (até 6 por serviço, ordem, texto alternativo); limite de 6 no banco (trigger), RLS por papel (anon só serviços ativos) e limpeza por trigger; `app.enqueue_photo_delete` passou a aceitar só keys do próprio negócio
- Gestão em Serviços (enviar em sequência, reordenar com botões, texto alternativo, remover com confirmação); miniatura no botão do serviço, galeria e visualização em tela cheia (`<dialog>`, teclado e toque) na página pública
- Perfil de imagem "galeria" em `lib/imagens/processar.ts` (1600 px, sem recorte); seed de demonstração com `SEED_DEMO_PHOTOS=1`

## Fase 7 (pós-MVP, sequencial) ✅ (concluída)

Workers Haiku no Orca, um por etapa, cada um a partir da `main` com a etapa anterior mergeada. Migrations reservadas: E4 `0012`, E5 `0013`.

### E4: Página no estilo Linktree com banner de fundo ✅ (concluída)
- Migration `0012_business_banner.sql`: `businesses.banner_key` (formato de key fixo) e `banner_tint` (cor média da imagem, placeholder enquanto carrega); limpeza por trigger ao excluir o negócio
- Perfil de imagem "banner" em `lib/imagens/processar.ts` (até 2000 px, sem recorte); envio e remoção em Configurações com prévia ao vivo
- Página pública: banner fixo cobrindo a tela com camada escura, coluna central de botões em pílula, botão de compartilhar; sem banner, o visual de hoje
- E2E do banner; contraste AA nos dois modos

### E5: Desempenho (analytics) ✅ (concluída)
- Migration `0013_analytics.sql`: `analytics_events` (sem IP, visitante por hash diário), `app.record_event` (security definer para o anon, valida, limita e deduplica), `bookings.price_cents` congelado na criação por trigger
- `POST /api/eventos` (beacon, filtro de bots, ignora o próprio dono, sempre 204); rastreador no cliente sem cookie nem storage
- Marcar falta na agenda (reservas passadas)
- `/painel/desempenho`: números principais com comparação, gráfico diário em SVG (com tabela acessível), funil, serviços, profissionais e cliques nos links; seed `SEED_DEMO_ANALYTICS=1`


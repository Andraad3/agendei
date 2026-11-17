# Agendei: escopo

## O problema

Pequenos negócios que vivem de horário marcado (barbearia, salão, estúdio de tatuagem, quadra, consultório) ainda agendam pelo WhatsApp. O dono perde tempo respondendo, marca dois clientes no mesmo horário e sofre com faltas porque ninguém lembra o cliente.

O Agendei dá a cada negócio uma página pública de reservas (`agendei.app/barbearia-do-ze`), uma agenda que atualiza em tempo real e lembretes automáticos.

## Usuários

| Papel | O que faz |
|---|---|
| **Dono** | Cadastra o negócio, os serviços, os profissionais e o horário de funcionamento; vê e gerencia a agenda |
| **Profissional** | Vê a própria agenda e bloqueia horários (folga, almoço) |
| **Cliente** | Reserva sem criar conta (nome, telefone, e-mail); cancela ou remarca por link |

## Funcionalidades do MVP

1. **Onboarding do negócio:** login do dono (e-mail com magic link), criação do negócio e do slug público.
2. **Cadastros:** serviços (nome, duração, preço), profissionais, quais serviços cada um faz, horário semanal de funcionamento e bloqueios pontuais.
3. **Disponibilidade:** dado um serviço, um profissional (ou "qualquer um") e um dia, lista os horários livres. Leva em conta a duração do serviço, o intervalo entre atendimentos, a antecedência mínima e o fuso do negócio.
4. **Reserva:** o cliente escolhe o horário e confirma. **Nunca pode haver duas reservas sobrepostas para o mesmo profissional**, nem com duas pessoas clicando ao mesmo tempo.
5. **Agenda em tempo real:** visão de dia e de semana no painel; uma reserva nova aparece sem recarregar a página.
6. **Notificações:** e-mail de confirmação na hora e lembrete 24h antes, com link para cancelar ou remarcar.
7. **Cancelar e remarcar:** link assinado e com validade, sem login, respeitando a antecedência mínima configurada.

## Fora do MVP (ideias para depois)

- Lembrete por WhatsApp (API oficial da Meta)
- Pagamento antecipado ou sinal (Stripe ou Mercado Pago, Pix)
- Lista de espera quando o dia está lotado
- Métricas para o dono: taxa de faltas, horários de pico, faturamento
- Sincronização com o Google Agenda

## Etapas pós-MVP (em desenvolvimento)

Executadas em sequência (cada uma depende da anterior). Detalhes de tarefa em `docs/PLANO.md`, Fases 6 e 7.

1. **E1 · Painel do profissional.** O dono convida um profissional pelo e-mail (link assinado de uso único, também copiável para mandar no WhatsApp). O profissional cria a senha e entra num painel próprio (`/profissional`) onde vê **só a própria agenda** (dia e semana, em tempo real), os próprios horários de trabalho (só leitura) e cria ou remove **os próprios bloqueios**. Isolamento por um papel novo do banco (`agendei_staff`) com RLS: um profissional não vê reservas de colegas, nem configurações, serviços para editar ou dados de outro negócio. O dono pode revogar o acesso.
2. **E2 · Fotos de perfil (Cloudflare R2).** Foto/logo do negócio (na página pública e no painel) e foto de cada profissional (enviada pelo dono ou pelo próprio profissional). O servidor valida e reprocessa a imagem (redimensiona, converte para WebP e remove metadados como GPS) antes de gravar. Armazenamento atrás de uma interface com dois drivers: **R2** (API S3) em produção e **disco local** no desenvolvimento e nos testes. Objetos antigos são apagados por um job da fila. Sem foto, continuam as iniciais.
3. **E3 · Fotos dos serviços.** O dono publica até 6 fotos por serviço (portfólio: cortes, tatuagens, a quadra), reordena e remove. Na página pública, o botão do serviço mostra a miniatura e, ao escolher o serviço, o cliente vê uma galeria com visualização em tela cheia (teclado e toque).
4. **E4 · Página no estilo Linktree com banner de fundo.** O dono sobe um banner que vira o fundo da página pública inteira (com uma camada escura para garantir a leitura), com a mesma validação e o mesmo reprocessamento das outras fotos. A página fica numa coluna central de botões em pílula (serviços com miniatura, duração e preço; WhatsApp e Instagram), com botão de compartilhar e prévia ao vivo nas Configurações.
5. **E5 · Desempenho (analytics).** Métricas próprias, sem serviço de terceiros, sem cookie e sem guardar IP: visitas e visitantes únicos (identificador que muda todo dia), cliques em cada serviço, WhatsApp e Instagram, funil dos passos da reserva e conversão. Receita a partir do preço gravado na reserva: realizada (atendimentos passados), prevista (confirmadas futuras) e perdida (cancelamentos e faltas), com ticket médio, ranking de serviços e resultado por profissional. O dono marca faltas na agenda. Painel "Desempenho" com períodos de 7, 30 e 90 dias e comparação com o período anterior.

## Os desafios técnicos (o que contar na entrevista)

1. **Concorrência na reserva.** Uma restrição de exclusão no Postgres (`EXCLUDE USING gist` sobre `tstzrange` por profissional) garante que não existam duas reservas sobrepostas, qualquer que seja a ordem em que as requisições chegam. Um teste automatizado dispara N reservas simultâneas no mesmo horário e verifica que exatamente uma passa.
2. **Fuso horário e horário de verão.** Tudo é gravado em UTC (`timestamptz`); o horário de funcionamento é guardado como hora local mais o fuso do negócio. O cálculo de disponibilidade é uma função pura, coberta por testes de casos de borda.
3. **Fila de jobs no próprio Postgres.** Os lembretes vão para uma tabela `jobs`, e um worker consome com `SELECT ... FOR UPDATE SKIP LOCKED`, com tentativas extras, backoff e idempotência (o mesmo lembrete nunca é enviado duas vezes).
4. **Multi-tenant seguro.** Row Level Security no Postgres por papel: o app conecta como um papel sem privilégio e troca de papel em cada transação (`SET LOCAL ROLE`), e o `app.user_id` da sessão filtra as linhas. Um dono nunca enxerga os dados de outro negócio, e há testes que tentam fazer exatamente isso.
5. **Tempo real.** LISTEN/NOTIFY + SSE: um trigger faz `NOTIFY` só com os ids, o servidor escuta com `LISTEN` e empurra os eventos para a agenda aberta do dono pelo SSE, filtrados pelo negócio da sessão.

## Stack

| Camada | Escolha | Motivo |
|---|---|---|
| App | Next.js (App Router) + TypeScript + Tailwind | Você já domina; Server Actions para as mutações |
| Banco, auth e tempo real | Postgres 17 puro (driver `postgres`) | Constraints de verdade, RLS com papéis, LISTEN/NOTIFY + SSE; roda local e em produção via Docker Compose |
| Validação | Zod | Os mesmos schemas no cliente e no servidor |
| E-mail | Resend + React Email | Simples, com plano gratuito |
| Worker | Serviço `worker` no compose (`runWorker` em loop) | Consome a tabela `jobs` |
| Testes | Vitest (unidade e integração com o banco) + Playwright (E2E) | |
| CI e deploy | GitHub Actions + Docker Compose (Caddy + Postgres) num servidor | |

## Modelo de dados (rascunho)

```
businesses      (id, owner_id, name, slug UNIQUE, timezone, min_notice_minutes, buffer_minutes, cancel_notice_minutes)
staff           (id, business_id, name, email, active)
services        (id, business_id, name, duration_minutes, price_cents, active)
staff_services  (staff_id, service_id)
working_hours   (id, staff_id, weekday 0-6, start_time, end_time)          -- hora local do negócio
time_off        (id, staff_id, period tstzrange)
bookings        (id, business_id, staff_id, service_id, customer_name, customer_email, customer_phone,
                 period tstzrange, status [confirmed|cancelled|completed|no_show], created_at)
                 EXCLUDE USING gist (staff_id WITH =, period WITH &&) WHERE (status = 'confirmed')
jobs            (id, type, payload jsonb, run_at, attempts, last_error, locked_at, done_at, idempotency_key UNIQUE)
```

## Critérios de pronto do MVP

- [ ] Um dono novo cria o negócio e recebe a primeira reserva em menos de 5 minutos
- [ ] O teste de concorrência (20 reservas simultâneas no mesmo horário) passa no CI: exatamente 1 é confirmada
- [ ] Os testes de RLS provam o isolamento entre negócios
- [ ] O lembrete chega 24h antes e não duplica quando o worker reinicia
- [ ] Deploy no ar com um negócio de demonstração preenchido
- [ ] README com diagrama, decisões, trade-offs e GIF da agenda em tempo real

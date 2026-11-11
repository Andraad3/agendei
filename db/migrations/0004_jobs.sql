-- Fila de jobs e e-mails (portada de supabase/migrations/20261111000100_jobs_queue.sql e do
-- 20261110100000 trigger de jobs). Ver docs/ESCOPO.md, desafio 3.
--
-- Padrão outbox: os jobs de e-mail nascem na mesma transação do insert da reserva
-- (trigger em bookings). A reserva e os jobs existem juntos ou não existem.
--
-- Garantia de entrega: at-least-once + idempotência.
--   * claim_jobs marca o job com locked_at. Se o worker morrer sem completar, o lock expira após
--     p_lock_timeout e outro worker pega o job de novo.
--   * Por isso o envio é idempotente: o idempotency_key do job é a chave de idempotência do e-mail.
--
-- Funções security definer (dono: postgres), search_path vazio. Só agendei_worker as executa.

-- ---------------------------------------------------------------------------
-- Trigger: reserva confirmada enfileira os e-mails
-- ---------------------------------------------------------------------------
create or replace function public.enqueue_booking_jobs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reminder_at timestamptz;
begin
  if new.status <> 'confirmed' then
    return null;
  end if;

  -- Confirmação: sai na hora.
  insert into public.jobs (type, payload, run_at, idempotency_key)
  values (
    'send_confirmation',
    jsonb_build_object('booking_id', new.id),
    now(),
    'send_confirmation:' || new.id
  )
  on conflict (idempotency_key) do nothing;

  -- Lembrete: 24h antes do atendimento. Reserva com menos de 24h não tem lembrete.
  v_reminder_at := lower(new.period) - interval '24 hours';
  if v_reminder_at > now() then
    insert into public.jobs (type, payload, run_at, idempotency_key)
    values (
      'send_reminder',
      jsonb_build_object('booking_id', new.id),
      v_reminder_at,
      'send_reminder:' || new.id
    )
    on conflict (idempotency_key) do nothing;
  end if;

  return null;
end;
$$;

revoke execute on function public.enqueue_booking_jobs() from public, agendei_anon, agendei_owner, agendei_worker;

create trigger bookings_enqueue_jobs
  after insert on public.bookings
  for each row execute function public.enqueue_booking_jobs();

-- ---------------------------------------------------------------------------
-- claim_jobs: reserva um lote de jobs prontos para um worker
-- ---------------------------------------------------------------------------
-- p_types é um filtro opcional por tipo (null = todos). Os testes o usam para não consumir jobs de outros.
create or replace function public.claim_jobs(
  p_limit int,
  p_lock_timeout interval default '5 minutes',
  p_types text[] default null
)
returns setof public.jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Jobs cujo lock expirou no limite de tentativas não serão mais executados: morrem aqui.
  update public.jobs j
     set failed_at = now(),
         locked_at = null,
         last_error = coalesce(j.last_error, 'lock expirado sem conclusão')
   where j.done_at is null
     and j.failed_at is null
     and j.locked_at is not null
     and j.locked_at < now() - p_lock_timeout
     and j.attempts >= j.max_attempts
     and (p_types is null or j.type = any(p_types));

  return query
  with picked as (
    select j.id
      from public.jobs j
     where j.done_at is null
       and j.failed_at is null
       and j.run_at <= now()
       and (j.locked_at is null or j.locked_at < now() - p_lock_timeout)
       and (p_types is null or j.type = any(p_types))
     order by j.run_at
     limit p_limit
     for update skip locked
  )
  update public.jobs j
     set locked_at = now(),
         attempts = j.attempts + 1
    from picked
   where j.id = picked.id
  returning j.*;
end;
$$;

-- ---------------------------------------------------------------------------
-- complete_job / fail_job
-- ---------------------------------------------------------------------------
create or replace function public.complete_job(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.jobs
     set done_at = now(),
         locked_at = null,
         last_error = null
   where id = p_id
     and done_at is null;
end;
$$;

-- Backoff exponencial: após a tentativa n, espera (2^n) * 30 s, com teto de 1 h.
-- A mesma fórmula está em lib/jobs/backoff.ts (testada em unidade).
create or replace function public.fail_job(p_id uuid, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.jobs%rowtype;
  v_delay interval;
begin
  select * into v_job from public.jobs where id = p_id for update;
  if not found or v_job.done_at is not null then
    return;
  end if;

  if v_job.attempts >= v_job.max_attempts then
    -- Esgotou as tentativas: job morto, não roda mais.
    update public.jobs
       set last_error = p_error,
           locked_at = null,
           failed_at = now()
     where id = p_id;
  else
    v_delay := least(power(2, v_job.attempts) * 30, 3600) * interval '1 second';
    update public.jobs
       set last_error = p_error,
           locked_at = null,
           run_at = now() + v_delay
     where id = p_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissões: só agendei_worker executa a fila
-- ---------------------------------------------------------------------------
revoke execute on function public.claim_jobs(int, interval, text[]) from public, agendei_anon, agendei_owner;
grant execute on function public.claim_jobs(int, interval, text[]) to agendei_worker;

revoke execute on function public.complete_job(uuid) from public, agendei_anon, agendei_owner;
grant execute on function public.complete_job(uuid) to agendei_worker;

revoke execute on function public.fail_job(uuid, text) from public, agendei_anon, agendei_owner;
grant execute on function public.fail_job(uuid, text) to agendei_worker;

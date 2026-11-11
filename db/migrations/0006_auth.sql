-- Autenticação própria: contas e sessões (substitui auth.users e o magic link do Supabase).
--
-- Tudo passa por funções security definer (dono: postgres, search_path vazio). Só agendei_anon
-- as executa; users.password_hash e sessions nunca são lidos por um papel de app diretamente.
--
-- Sessão: o servidor gera um token aleatório (32 bytes), manda no cookie e grava só o sha256.
--   * validade de 30 dias, renovação deslizante: cada uso (no máximo 1 vez por minuto) empurra
--     expires_at para now() + 30 dias e atualiza last_seen_at.
--   * a constante da validade (30 dias) também está em lib/auth/session.ts.

-- ---------------------------------------------------------------------------
-- create_user: cria a conta. Erro com hint `email_taken` se o e-mail já existe.
-- ---------------------------------------------------------------------------
create or replace function app.create_user(p_email text, p_password_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_id uuid;
begin
  if v_email is null or v_email not like '%_@_%' or p_password_hash is null or length(p_password_hash) = 0 then
    raise exception 'dados de cadastro inválidos'
      using errcode = 'P0001', hint = 'invalid_credentials';
  end if;

  begin
    insert into public.users (email, password_hash)
    values (v_email, p_password_hash)
    returning id into v_id;
  exception
    when unique_violation then
      raise exception 'e-mail já cadastrado'
        using errcode = 'P0001', hint = 'email_taken';
  end;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- get_user_for_login: id e hash de quem tem este e-mail (vazio se não existe).
-- O servidor confere a senha com argon2 e responde a mesma mensagem nos dois casos.
-- ---------------------------------------------------------------------------
create or replace function app.get_user_for_login(p_email text)
returns table (id uuid, password_hash text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.password_hash
  from public.users u
  where u.email = lower(btrim(p_email));
$$;

-- ---------------------------------------------------------------------------
-- create_session: grava o hash do token. expires_at precisa estar no futuro.
-- ---------------------------------------------------------------------------
create or replace function app.create_session(p_user_id uuid, p_id_hash bytea, p_expires_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_expires_at is null or p_expires_at <= now() or octet_length(p_id_hash) <> 32 then
    raise exception 'sessão inválida'
      using errcode = 'P0001', hint = 'invalid_session';
  end if;

  insert into public.sessions (id_hash, user_id, expires_at)
  values (p_id_hash, p_user_id, p_expires_at);
end;
$$;

-- ---------------------------------------------------------------------------
-- get_session_user: quem é dona da sessão, se ainda vale. Renova deslizando (no máximo 1x/min).
-- Devolve zero linhas para sessão inexistente ou expirada.
-- ---------------------------------------------------------------------------
create or replace function app.get_session_user(p_id_hash bytea)
returns table (user_id uuid, email text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_session public.sessions%rowtype;
  v_email text;
begin
  select s.* into v_session
  from public.sessions s
  where s.id_hash = p_id_hash
    and s.expires_at > now();
  if not found then
    return;
  end if;

  if v_session.last_seen_at < now() - interval '1 minute' then
    update public.sessions s
       set last_seen_at = now(),
           expires_at = now() + interval '30 days'
     where s.id_hash = p_id_hash
    returning s.* into v_session;
  end if;

  select u.email into v_email from public.users u where u.id = v_session.user_id;

  return query select v_session.user_id, v_email, v_session.expires_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- delete_session: logout. Apagar uma sessão que não existe não é erro.
-- ---------------------------------------------------------------------------
create or replace function app.delete_session(p_id_hash bytea)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.sessions where id_hash = p_id_hash;
$$;

-- ---------------------------------------------------------------------------
-- delete_expired_sessions: limpeza periódica (quem chama é o worker). Devolve quantas apagou.
-- ---------------------------------------------------------------------------
create or replace function app.delete_expired_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.sessions where expires_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------
revoke execute on function app.create_user(text, text) from public;
revoke execute on function app.get_user_for_login(text) from public;
revoke execute on function app.create_session(uuid, bytea, timestamptz) from public;
revoke execute on function app.get_session_user(bytea) from public;
revoke execute on function app.delete_session(bytea) from public;
revoke execute on function app.delete_expired_sessions() from public;

grant execute on function app.create_user(text, text) to agendei_anon;
grant execute on function app.get_user_for_login(text) to agendei_anon;
grant execute on function app.create_session(uuid, bytea, timestamptz) to agendei_anon;
grant execute on function app.get_session_user(bytea) to agendei_anon;
grant execute on function app.delete_session(bytea) to agendei_anon;
grant execute on function app.delete_expired_sessions() to agendei_worker;

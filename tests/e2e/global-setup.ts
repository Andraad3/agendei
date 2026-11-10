import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { apagarNegocio, sql, sufixo } from "./helpers/banco";

// Aquecimento do Realtime antes da suíte. Logo depois de `supabase db reset` (ou de o serviço
// reiniciar), o Realtime aceita assinaturas (SUBSCRIBED) mas não entrega eventos por ~20 s. Sem
// esperar, os primeiros testes de tempo real falham por causa do serviço, não do app. Aqui um
// dono temporário assina a agenda e insere reservas por SQL até um INSERT chegar.

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "CHAVE_LOCAL_DO_SUPABASE_REMOVIDA";
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY ?? "CHAVE_LOCAL_DO_SUPABASE_REMOVIDA";
const TEMPO_LIMITE_MS = 90_000;
const INTERVALO_MS = 3_000;

/**
 * Conta de demonstração do painel (botão em /login). Criada só se não existir: trocar a senha de
 * uma conta revoga as sessões dela (o Auth derruba o refresh token), então nunca fazemos isso
 * durante a suíte, que roda em paralelo.
 */
async function garantirDonoDemo(admin: SupabaseClient) {
  const email = process.env.DEMO_OWNER_EMAIL;
  const senha = process.env.DEMO_OWNER_PASSWORD;
  if (!email || !senha) throw new Error("globalSetup: DEMO_OWNER_EMAIL e DEMO_OWNER_PASSWORD são obrigatórios");

  const banco = sql();
  const [existente] = await banco<{ id: string }[]>`select id from auth.users where email = ${email}`;
  if (existente) return;

  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error || !data.user) throw new Error(`globalSetup: createUser demo: ${error?.message}`);
  await banco`
    insert into public.businesses (owner_id, name, slug, timezone)
    values (${data.user.id}::uuid, 'Negócio de demonstração (E2E)', 'e2e-demo-painel', 'America/Sao_Paulo')
    on conflict (slug) do nothing`;
}

export default async function globalSetup() {
  if (process.env.E2E_PULAR_AQUECIMENTO) return;

  const admin = createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await garantirDonoDemo(admin);

  const email = `aquecimento-${sufixo()}@example.test`;
  const senha = `senha-${crypto.randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error || !data.user) throw new Error(`aquecimento: createUser: ${error?.message}`);
  const dono = { id: data.user.id, email };

  const banco = sql();
  const [negocio] = await banco<{ id: string }[]>`
    insert into public.businesses (owner_id, name, slug, timezone)
    values (${dono.id}::uuid, 'Aquecimento do Realtime', ${`aquecimento-${sufixo()}`}, 'America/Sao_Paulo')
    returning id`;
  const [staff] = await banco<{ id: string }[]>`
    insert into public.staff (business_id, name) values (${negocio.id}::uuid, 'Aquecimento') returning id`;
  const [servico] = await banco<{ id: string }[]>`
    insert into public.services (business_id, name, duration_minutes) values (${negocio.id}::uuid, 'Teste', 30) returning id`;

  const cliente = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const { data: login, error: erroLogin } = await cliente.auth.signInWithPassword({ email, password: senha });
    if (erroLogin || !login.session) throw new Error(`aquecimento: login: ${erroLogin?.message}`);
    await cliente.realtime.setAuth(login.session.access_token);

    let recebido = false;
    const canal = cliente
      .channel(`aquecimento-${negocio.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "bookings", filter: `business_id=eq.${negocio.id}` },
        () => {
          recebido = true;
        },
      )
      .subscribe();

    const inicio = Date.now();
    let dia = 0;
    while (!recebido && Date.now() - inicio < TEMPO_LIMITE_MS) {
      // Uma reserva por dia (dias distantes, sem sobreposição): cada tentativa é independente.
      await banco`
        insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period)
        select ${negocio.id}::uuid, ${staff.id}::uuid, ${servico.id}::uuid, 'Aquecimento', ${`aquecimento${dia}@example.test`}, '+5511900000000',
               tstzrange(((current_date + 400 + ${dia}::int) + time '10:00') at time zone 'America/Sao_Paulo',
                         ((current_date + 400 + ${dia}::int) + time '10:30') at time zone 'America/Sao_Paulo', '[)')`;
      dia++;
      await new Promise((r) => setTimeout(r, INTERVALO_MS));
    }
    await cliente.removeChannel(canal);
    if (!recebido) {
      throw new Error(`aquecimento: o Realtime não entregou nenhum INSERT em ${TEMPO_LIMITE_MS / 1000} s`);
    }
  } finally {
    await cliente.removeAllChannels();
    await apagarNegocio({ id: negocio.id, dono });
  }
}

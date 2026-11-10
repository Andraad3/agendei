import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Fixture,
  type Owner,
  type Sql,
  anonClient,
  connect,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
} from "./helpers";

// Dia fixo bem no futuro, com offset explícito (America/Sao_Paulo, sem horário de verão).
const day = "2035-06-11";
const at = (hhmm: string) => `${day}T${hhmm}:00-03:00`;

/** Quanto tempo esperar para provar que um evento NÃO chega. */
const SILENCE_MS = 3_000;
/** Quanto tempo esperar por um evento que deve chegar. */
const DELIVERY_MS = 10_000;

type RealtimeEvent = {
  eventType: "INSERT" | "UPDATE" | "DELETE";
  new: Record<string, unknown>;
  old: Record<string, unknown>;
};

type Listener = {
  events: RealtimeEvent[];
  /** Resolve quando o canal está SUBSCRIBED (o servidor já aceitou a assinatura). */
  ready: Promise<void>;
  /** Espera um evento que satisfaça o predicado. Falha se não chegar a tempo. */
  waitFor: (match: (e: RealtimeEvent) => boolean, ms?: number) => Promise<RealtimeEvent>;
  close: () => Promise<void>;
};

/**
 * Assina `public.bookings` filtrado por negócio, como faz a agenda (INSERT, UPDATE e DELETE).
 * O cliente já deve estar logado: o Realtime usa o JWT do usuário e o RLS decide o que chega.
 */
function listen(client: SupabaseClient, businessId: string): Listener {
  const events: RealtimeEvent[] = [];
  const waiters: Array<{ match: (e: RealtimeEvent) => boolean; resolve: (e: RealtimeEvent) => void }> = [];
  const push = (e: RealtimeEvent) => {
    events.push(e);
    for (const w of [...waiters]) {
      if (w.match(e)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(e);
      }
    }
  };

  const filter = `business_id=eq.${businessId}`;
  const channel: RealtimeChannel = client
    .channel(`it-bookings-${crypto.randomUUID()}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "bookings", filter }, (p) =>
      push({ eventType: "INSERT", new: p.new as Record<string, unknown>, old: {} }),
    )
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "bookings", filter }, (p) =>
      push({ eventType: "UPDATE", new: p.new as Record<string, unknown>, old: p.old as Record<string, unknown> }),
    )
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "bookings", filter }, (p) =>
      push({ eventType: "DELETE", new: {}, old: p.old as Record<string, unknown> }),
    );

  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("canal não ficou SUBSCRIBED a tempo")), DELIVERY_MS);
    channel.subscribe((status, err) => {
      if (status === "SUBSCRIBED") {
        clearTimeout(timer);
        resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        clearTimeout(timer);
        reject(new Error(`canal falhou: ${status} ${err?.message ?? ""}`));
      }
    });
  });

  return {
    events,
    ready,
    waitFor(match, ms = DELIVERY_MS) {
      const found = events.find(match);
      if (found) return Promise.resolve(found);
      return new Promise<RealtimeEvent>((resolve, reject) => {
        const waiter = { match, resolve };
        waiters.push(waiter);
        setTimeout(() => {
          const idx = waiters.indexOf(waiter);
          if (idx >= 0) {
            waiters.splice(idx, 1);
            reject(new Error(`evento não chegou em ${ms} ms`));
          }
        }, ms);
      });
    },
    async close() {
      await client.removeChannel(channel);
    },
  };
}

async function signedInClient(owner: Owner): Promise<SupabaseClient> {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({ email: owner.email, password: owner.password });
  if (error) throw new Error(`login falhou: ${error.message}`);
  return client;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Dia separado do usado pelo teste, só para o aquecimento (não colide com as reservas do teste). */
const warmupDay = "2035-06-10";
const WARMUP_ATTEMPTS = 8;

/**
 * Aquecimento do Realtime. Logo após `supabase start`/`db reset` o tenant do Realtime ainda
 * sobe: o canal pode ficar SUBSCRIBED e, mesmo assim, não entregar eventos. Por isso cada
 * tentativa assina, cria uma reserva de prova e exige o INSERT de volta; se não chegar, o
 * canal é removido e a tentativa repete com backoff. Cada tentativa usa um horário novo, para
 * que uma reserva de prova antiga não cause conflito de exclusão na seguinte.
 */
async function warmUpRealtime(client: SupabaseClient, sql: Sql, f: Fixture) {
  let delay = 500;
  let lastError: unknown;
  for (let attempt = 0; attempt < WARMUP_ATTEMPTS; attempt++) {
    const hour = 9 + Math.floor((attempt * 40) / 60);
    const minute = (attempt * 40) % 60;
    const hhmm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    const probe = listen(client, f.businessId);
    try {
      await probe.ready;
      const [booking] = await createBooking(sql, f, `${warmupDay}T${hhmm}:00-03:00`, { name: "Aquecimento" });
      await probe.waitFor((e) => e.eventType === "INSERT" && e.new.id === booking.id, 5_000);
      await probe.close();
      return;
    } catch (err) {
      lastError = err;
      await probe.close().catch(() => {});
      await pause(delay);
      delay = Math.min(delay * 2, 5_000);
    }
  }
  throw new Error(`Realtime não entregou o evento de prova após ${WARMUP_ATTEMPTS} tentativas: ${String(lastError)}`);
}

describe("realtime: agenda do dono", () => {
  let sql: Sql;
  let ownerA: Owner;
  let ownerB: Owner;
  let fA: Fixture;
  let fB: Fixture;
  let clientA: SupabaseClient;
  let clientB: SupabaseClient;
  const listeners: Listener[] = [];

  beforeAll(async () => {
    sql = connect(2);
    ownerA = await createOwner("rt-a");
    ownerB = await createOwner("rt-b");
    fA = await createFixture(sql, ownerA.id);
    fB = await createFixture(sql, ownerB.id);
    clientA = await signedInClient(ownerA);
    clientB = await signedInClient(ownerB);
    await warmUpRealtime(clientA, sql, fA);
  }, 120_000);

  afterAll(async () => {
    for (const l of listeners) await l.close();
    await deleteBusinesses(sql, [fA?.businessId, fB?.businessId].filter(Boolean));
    if (ownerA) await deleteOwner(ownerA.id);
    if (ownerB) await deleteOwner(ownerB.id);
    await sql.end();
  });

  it("dono A recebe INSERT e UPDATE do próprio negócio; dono B não recebe nada do negócio de A", async () => {
    // A: assina o próprio negócio. B: assina o próprio negócio e também o de A (o RLS deve barrar).
    const listenA = listen(clientA, fA.businessId);
    const listenB = listen(clientB, fB.businessId);
    const spyBOnA = listen(clientB, fA.businessId);
    listeners.push(listenA, listenB, spyBOnA);
    await Promise.all([listenA.ready, listenB.ready, spyBOnA.ready]);

    // INSERT via create_booking no negócio de A.
    const [booking] = await createBooking(sql, fA, at("10:00"), { name: "Cliente Realtime" });
    const inserted = await listenA.waitFor((e) => e.eventType === "INSERT" && e.new.id === booking.id);
    expect(inserted.new).toMatchObject({ id: booking.id, business_id: fA.businessId, status: "confirmed" });

    // Silêncio para B: nem o canal do próprio negócio nem o espião do negócio de A recebem o INSERT.
    await pause(SILENCE_MS);
    expect(listenB.events).toEqual([]);
    expect(spyBOnA.events).toEqual([]);

    // Cancelamento = UPDATE de status, feito pelo SQL direto (bypass de RLS, como o worker faria).
    await sql`update public.bookings set status = 'cancelled' where id = ${booking.id}`;
    const updated = await listenA.waitFor((e) => e.eventType === "UPDATE" && e.new.id === booking.id);
    expect(updated.new.status).toBe("cancelled");
    expect(updated.old.status).toBe("confirmed");

    await pause(SILENCE_MS);
    expect(listenB.events).toEqual([]);
    expect(spyBOnA.events).toEqual([]);
  });
});

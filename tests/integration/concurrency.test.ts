import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Fixture,
  type Owner,
  connect,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  type Sql,
} from "./helpers";

const N = 20;

describe("create_booking: concorrência", () => {
  let admin: Sql;
  let owner: Owner;
  let f: Fixture;

  beforeAll(async () => {
    admin = connect(1);
    owner = await createOwner("concurrency");
    f = await createFixture(admin, owner.id);
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [f.businessId]);
    await deleteOwner(owner.id);
    await admin.end();
  });

  it(`${N} reservas simultâneas no mesmo horário: exatamente 1 confirmada`, async () => {
    // N conexões distintas (max: 1 cada), para que as transações rodem de verdade em paralelo.
    const clients = Array.from({ length: N }, () => connect(1));
    const start = "2035-07-02T10:00:00-03:00";

    try {
      // Aquece todas as conexões antes de disparar, para que o disparo seja simultâneo.
      await Promise.all(clients.map((c) => c`select 1`));

      const results = await Promise.allSettled(
        clients.map((c, i) =>
          createBooking(c, f, start, {
            name: `Cliente ${i}`,
            email: `cliente${i}@example.test`,
          }),
        ),
      );

      const ok = results.filter((r) => r.status === "fulfilled");
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");

      expect(ok).toHaveLength(1);
      expect(failed).toHaveLength(N - 1);
      for (const r of failed) {
        expect((r.reason as { hint?: string }).hint).toBe("slot_taken");
      }

      const [{ count }] = await admin<{ count: number }[]>`
        select count(*)::int as count from public.bookings
        where staff_id = ${f.staffId} and status = 'confirmed'
          and period && tstzrange(${start}::timestamptz, ${"2035-07-02T10:30:00-03:00"}::timestamptz, '[)')`;
      expect(count).toBe(1);
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
  }, 60_000);
});

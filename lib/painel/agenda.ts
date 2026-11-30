/**
 * Dados da agenda do dono: reservas confirmadas que tocam uma faixa e os nomes para exibir
 * (o Realtime traz só ids). Consultas em `withOwner`.
 */
import { withOwner, type Sql } from "@/lib/db/client";
import { toAgendaBooking, type AgendaBookingRow } from "@/lib/agenda-realtime";
import type { AgendaBooking } from "@/lib/agenda";
import type { BloqueioDaAgenda, CalendarioDaAgenda, HorarioDaAgenda } from "@/lib/agenda-grade";

export async function buscarReservasDaFaixa(
  userId: string,
  businessId: string,
  de: Date,
  ate: Date,
  sql?: Sql,
): Promise<AgendaBooking[]> {
  const linhas = await withOwner(
    userId,
    (tx) => tx<
      {
        id: string;
        period: string;
        customer_name: string;
        customer_phone: string;
        staff_id: string;
        status: string;
        service_name: string | null;
        staff_name: string | null;
      }[]
    >`
      select b.id, b.period::text as period, b.customer_name, b.customer_phone, b.staff_id::text as staff_id,
             b.status::text as status, sv.name as service_name, st.name as staff_name
      from public.bookings b
      left join public.services sv on sv.id = b.service_id
      left join public.staff st on st.id = b.staff_id
      where b.business_id = ${businessId}::uuid
        and b.status in ('confirmed', 'completed', 'no_show')
        and b.period && tstzrange(${de}::timestamptz, ${ate}::timestamptz, '[)')
      order by lower(b.period)`,
    sql,
  );

  const reservas: AgendaBooking[] = [];
  for (const linha of linhas) {
    const row: AgendaBookingRow = {
      id: linha.id,
      period: linha.period,
      customer_name: linha.customer_name,
      customer_phone: linha.customer_phone,
      services: linha.service_name === null ? null : { name: linha.service_name },
      staff: linha.staff_name === null ? null : { name: linha.staff_name },
      staff_id: linha.staff_id,
      status: linha.status,
    };
    const reserva = toAgendaBooking(row);
    if (reserva) reservas.push(reserva);
  }
  return reservas;
}

/** Nomes de serviços e profissionais do negócio (mapas id -> nome para o Realtime). */
export async function listarNomesDaAgenda(
  userId: string,
  businessId: string,
  sql?: Sql,
): Promise<{
  services: { id: string; name: string }[];
  staff: { id: string; name: string; photo_key: string | null }[];
}> {
  return withOwner(
    userId,
    async (tx) => {
      const services = await tx<{ id: string; name: string }[]>`
        select id, name from public.services where business_id = ${businessId}::uuid`;
      const staff = await tx<{ id: string; name: string; photo_key: string | null }[]>`
        select id, name, photo_key from public.staff where business_id = ${businessId}::uuid order by name, id`;
      return { services, staff };
    },
    sql,
  );
}

export async function buscarCalendarioDaAgenda(userId: string, businessId: string, de: Date, ate: Date) {
  return withOwner(userId, async (tx) => {
    const equipe = await tx<{ id: string; name: string; photo_key: string | null; active: boolean }[]>`
      select id, name, photo_key, active from public.staff
      where business_id = ${businessId}::uuid order by name, id`;
    const horarios = await tx<(HorarioDaAgenda & { staff_id: string })[]>`
      select h.staff_id, h.weekday, h.start_time, h.end_time from public.working_hours h
      join public.staff s on s.id = h.staff_id
      where s.business_id = ${businessId}::uuid and s.active order by h.start_time`;
    const bloqueios = await tx<(BloqueioDaAgenda & { staff_id: string })[]>`
      select b.id, b.staff_id, b.period::text as period from public.time_off b
      join public.staff s on s.id = b.staff_id
      where s.business_id = ${businessId}::uuid and s.active
        and b.period && tstzrange(${de}::timestamptz, ${ate}::timestamptz, '[)')`;

    const calendario: CalendarioDaAgenda = Object.fromEntries(
      equipe.filter((staff) => staff.active).map((staff) => [staff.id, { horarios: [], bloqueios: [] }]),
    );
    for (const { staff_id, ...horario } of horarios) calendario[staff_id]?.horarios.push(horario);
    for (const { staff_id, ...bloqueio } of bloqueios) calendario[staff_id]?.bloqueios.push(bloqueio);
    return { equipe, calendario };
  });
}

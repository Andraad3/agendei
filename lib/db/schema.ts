/**
 * Tipos das linhas do banco, escritos à mão (sem gerador). Espelham db/migrations/.
 * Convenções do driver `postgres`: timestamptz vira Date, time vira string "HH:MM:SS",
 * tstzrange vira string (ex.: '["2035-06-11 13:00:00+00","2035-06-11 13:30:00+00")'),
 * bytea vira Buffer, enum e text viram string.
 */

export type BookingStatus = "confirmed" | "cancelled" | "completed" | "no_show";

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  created_at: Date;
};

export type SessionRow = {
  id_hash: Buffer;
  user_id: string;
  created_at: Date;
  expires_at: Date;
  last_seen_at: Date;
};

export type BusinessRow = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  timezone: string;
  min_notice_minutes: number;
  buffer_minutes: number;
  cancel_notice_minutes: number;
  created_at: Date;
};

export type StaffRow = {
  id: string;
  business_id: string;
  name: string;
  email: string | null;
  active: boolean;
  created_at: Date;
};

export type ServiceRow = {
  id: string;
  business_id: string;
  name: string;
  duration_minutes: number;
  price_cents: number;
  active: boolean;
  created_at: Date;
};

export type StaffServiceRow = { staff_id: string; service_id: string };

export type WorkingHoursRow = {
  id: string;
  staff_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
};

export type TimeOffRow = {
  id: string;
  staff_id: string;
  period: string;
  created_at: Date;
};

export type BookingRow = {
  id: string;
  business_id: string;
  staff_id: string;
  service_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  period: string;
  status: BookingStatus;
  created_at: Date;
};

export type JobRow = {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  run_at: Date;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  locked_at: Date | null;
  done_at: Date | null;
  failed_at: Date | null;
  idempotency_key: string;
  created_at: Date;
};

/** Linha de get_busy_intervals: só agenda, nunca dados de cliente. */
export type BusyIntervalRow = {
  staff_id: string;
  starts_at: Date;
  ends_at: Date;
  kind: "booking" | "time_off";
};

/** Notificação de LISTEN booking_changes: só ids (nunca dados de cliente). */
export type BookingChangePayload = {
  op: "INSERT" | "UPDATE" | "DELETE";
  id: string;
  business_id: string;
};

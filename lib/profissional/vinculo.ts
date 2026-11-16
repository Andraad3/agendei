/**
 * Vínculo da conta com um profissional (staff.user_id) e o negócio dele. Consultas em
 * `withStaff`: a RLS devolve o próprio cadastro e o próprio negócio, e nada mais.
 */
import { withStaff, type Sql } from "@/lib/db/client";

export type VinculoProfissional = {
  staffId: string;
  staffName: string;
  staffEmail: string | null;
  businessId: string;
  businessName: string;
  businessSlug: string;
  timezone: string;
  accentColor: string;
  staffPhotoKey: string | null;
  businessPhotoKey: string | null;
};

/** Profissional ativo ligado a esta conta, ou `null` se a conta não é profissional. */
export async function buscarVinculoDoProfissional(userId: string, sql?: Sql): Promise<VinculoProfissional | null> {
  const linhas = await withStaff(
    userId,
    (tx) => tx<
      {
        staff_id: string;
        staff_name: string;
        staff_email: string | null;
        business_id: string;
        business_name: string;
        business_slug: string;
        timezone: string;
        accent_color: string;
        staff_photo_key: string | null;
        business_photo_key: string | null;
      }[]
    >`
      select s.id as staff_id, s.name as staff_name, s.email as staff_email,
             b.id as business_id, b.name as business_name, b.slug as business_slug,
             b.timezone, b.accent_color, s.photo_key as staff_photo_key, b.photo_key as business_photo_key
      from public.staff s
      join public.businesses b on b.id = s.business_id
      where s.id = app.current_staff_id()`,
    sql,
  );
  const linha = linhas[0];
  if (!linha) return null;
  return {
    staffId: linha.staff_id,
    staffName: linha.staff_name,
    staffEmail: linha.staff_email,
    businessId: linha.business_id,
    businessName: linha.business_name,
    businessSlug: linha.business_slug,
    timezone: linha.timezone,
    accentColor: linha.accent_color,
    staffPhotoKey: linha.staff_photo_key,
    businessPhotoKey: linha.business_photo_key,
  };
}

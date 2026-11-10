-- MVP: um dono tem um negócio (o painel assume isso). Garante no banco, não só no app.
create unique index if not exists businesses_owner_id_key on public.businesses (owner_id);
drop index if exists public.businesses_owner_id_idx;

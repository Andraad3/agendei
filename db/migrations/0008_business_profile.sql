alter table public.businesses
  add column bio text check (bio is null or char_length(bio) <= 160),
  add column whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9]{10,15}$'),
  add column instagram text check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  add column address text check (address is null or char_length(address) <= 200),
  add column accent_color text not null default 'blue'
    check (accent_color in ('blue', 'green', 'purple', 'orange', 'pink', 'teal'));

grant select (bio, whatsapp, instagram, address, accent_color)
  on public.businesses to agendei_anon;
grant select (bio, whatsapp, instagram, address, accent_color)
  on public.businesses to agendei_owner;
grant update (bio, whatsapp, instagram, address, accent_color)
  on public.businesses to agendei_owner;


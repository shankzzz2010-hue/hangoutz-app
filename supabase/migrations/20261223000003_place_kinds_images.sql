-- Places as the foundation of mutual interests (founder brief 2026-12-17, ADR-052).
--
-- 1. place_kinds: a fixed list of structured kinds (climbing, hawker, park ...) in broad themes.
--    places.kind points at one. Mutual interests match on kind and theme, not on text.
-- 2. place_images: every photo of a place, with its credit, source and order. One is primary.
--    The primary is mirrored into places.photo_* by trigger, so every screen that already reads
--    places keeps working and all of them read the same canonical record.
-- 3. places.website: the official site where we have one (never guessed).
--
-- Reads are public for active places (like places); writes are admin-only, enforced here.

-- 1. Kinds ------------------------------------------------------------------------------------
create table public.place_kinds (
  key text primary key check (key ~ '^[a-z_]{2,24}$'),
  label text not null check (char_length(label) between 1 and 40),
  theme text not null check (theme in ('food', 'nature', 'heritage', 'active', 'play', 'spaces', 'make', 'shopping')),
  position int not null default 0
);
comment on table public.place_kinds is
  'Structured kinds of place. Keep in step with PLACE_KINDS in packages/shared/src/placeKinds.ts.';

insert into public.place_kinds (key, label, theme, position) values
  ('hawker', 'Hawker centres', 'food', 1),
  ('cafe', 'Cafes & bakeries', 'food', 2),
  ('restaurant', 'Restaurants', 'food', 3),
  ('dessert', 'Desserts', 'food', 4),
  ('bar', 'Bars', 'food', 5),
  ('reserve', 'Reserves & trails', 'nature', 6),
  ('coast', 'Beaches & islands', 'nature', 7),
  ('garden', 'Gardens', 'nature', 8),
  ('allotment', 'Allotment gardens', 'nature', 9),
  ('therapeutic', 'Therapeutic gardens', 'nature', 10),
  ('playground', 'Nature playgrounds', 'nature', 11),
  ('park', 'Parks', 'nature', 12),
  ('museum', 'Museums & galleries', 'heritage', 13),
  ('historic', 'Historic sites', 'heritage', 14),
  ('worship', 'Places of worship', 'heritage', 15),
  ('pool', 'Pools', 'active', 16),
  ('climbing', 'Climbing', 'active', 17),
  ('court', 'Courts & sport halls', 'active', 18),
  ('stadium', 'Stadiums & sport centres', 'active', 19),
  ('fitness', 'Fitness corners', 'active', 20),
  ('golf', 'Golf', 'active', 21),
  ('water_sports', 'Water sports', 'active', 22),
  ('attraction', 'Big attractions', 'play', 23),
  ('escape_room', 'Escape rooms', 'play', 24),
  ('arcade', 'Arcades, bowling & rides', 'play', 25),
  ('vr', 'VR', 'play', 26),
  ('cinema', 'Cinemas & comedy', 'play', 27),
  ('kids_play', 'Kids’ play spaces', 'play', 28),
  ('casino', 'Casinos (21+)', 'play', 29),
  ('library', 'Libraries', 'spaces', 30),
  ('study', 'Study spots', 'spaces', 31),
  ('community_space', 'Public & third spaces', 'spaces', 32),
  ('workshop', 'Workshops & studios', 'make', 33),
  ('mall', 'Malls & markets', 'shopping', 34),
  ('landmark', 'Landmarks & neighbourhoods', 'heritage', 35);

alter table public.place_kinds enable row level security;
create policy place_kinds_select on public.place_kinds for select to anon, authenticated using (true);
create policy place_kinds_admin on public.place_kinds for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.place_kinds to anon, authenticated;
grant insert, update, delete on public.place_kinds to authenticated;
grant all on public.place_kinds to service_role;

alter table public.places
  add column kind text references public.place_kinds (key) on update cascade on delete set null,
  add column website text check (website is null or (website ~ '^https://' and char_length(website) <= 300));
create index places_kind_idx on public.places (kind);
comment on column public.places.kind is 'Structured kind (place_kinds.key); what mutual interests match on.';
comment on column public.places.website is 'Official website, https only. Left empty unless known.';
grant select (kind, website) on public.places to anon, authenticated;
grant insert (kind, website), update (kind, website) on public.places to authenticated;

-- 2. Images -----------------------------------------------------------------------------------
create table public.place_images (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places on delete cascade,
  -- Path inside the public place-photos bucket; a 640px copy lives at thumbs/<storage_path>.
  storage_path text not null check (storage_path ~ '^[a-z0-9][a-z0-9/_.-]{2,200}$'),
  is_primary boolean not null default false,
  display_order int not null default 0 check (display_order between 0 and 99),
  credit text check (credit is null or char_length(credit) <= 300),
  source_url text check (source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 500)),
  -- Shows the kind of place, not this exact place (labelled in the app).
  representative boolean not null default false,
  -- Where it came from: commons (Wikimedia Commons, freely licensed), upload (our own), other.
  source text not null default 'commons' check (source in ('commons', 'upload', 'other')),
  created_at timestamptz not null default now(),
  unique (place_id, storage_path)
);
create unique index place_images_one_primary on public.place_images (place_id) where is_primary;
create index place_images_place_idx on public.place_images (place_id, display_order);
comment on table public.place_images is
  'Every photo of a place. The primary one is mirrored into places.photo_* by place_images_sync.';

alter table public.place_images enable row level security;
create policy place_images_select on public.place_images for select to anon, authenticated
  using (exists (select 1 from public.places p where p.id = place_id));  -- follows places' own policy
create policy place_images_admin_insert on public.place_images for insert to authenticated
  with check (public.is_admin());
create policy place_images_admin_update on public.place_images for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy place_images_admin_delete on public.place_images for delete to authenticated
  using (public.is_admin());
grant select on public.place_images to anon, authenticated;
grant insert, update, delete on public.place_images to authenticated;
grant all on public.place_images to service_role;

-- Marking one image primary unmarks the others (BEFORE, so the one-primary index never trips).
create or replace function public.place_images_one_primary()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_primary then
    update public.place_images set is_primary = false
      where place_id = new.place_id and id <> new.id and is_primary;
  end if;
  return new;
end $$;
revoke all on function public.place_images_one_primary() from public, anon, authenticated;
grant execute on function public.place_images_one_primary() to service_role;
create trigger place_images_one_primary before insert or update of is_primary on public.place_images
  for each row execute function public.place_images_one_primary();

-- Keep places.photo_* equal to the primary image (or the first by order when none is marked).
create or replace function public.place_images_sync()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pid uuid := case when tg_op = 'DELETE' then old.place_id else new.place_id end;
  img public.place_images;
begin
  select * into img from public.place_images
    where place_id = pid order by is_primary desc, display_order, created_at limit 1;
  update public.places set
    photo_path = img.storage_path,
    photo_credit = img.credit,
    photo_source_url = img.source_url,
    photo_representative = coalesce(img.representative, false)
  where id = pid
    and (photo_path is distinct from img.storage_path
      or photo_credit is distinct from img.credit
      or photo_source_url is distinct from img.source_url
      or photo_representative is distinct from coalesce(img.representative, false));
  return null;
end $$;
revoke all on function public.place_images_sync() from public, anon, authenticated;
grant execute on function public.place_images_sync() to service_role;
create trigger place_images_sync after insert or update or delete on public.place_images
  for each row execute function public.place_images_sync();

-- Backfill: each existing place photo becomes its primary image.
insert into public.place_images (place_id, storage_path, is_primary, credit, source_url, representative, source)
select id, photo_path, true, photo_credit, photo_source_url, photo_representative,
       case when photo_source_url like 'https://commons.wikimedia.org/%' then 'commons' else 'other' end
from public.places
where photo_path is not null and photo_path ~ '^[a-z0-9][a-z0-9/_.-]{2,200}$'
on conflict (place_id, storage_path) do nothing;

-- 3. Admin review helper: what each place is missing. Admin-only.
create or replace function public.admin_place_gaps()
returns table (id uuid, name text, kind text, images int, missing text[])
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.kind,
    (select count(*)::int from public.place_images i where i.place_id = p.id),
    array_remove(array[
      case when not exists (select 1 from public.place_images i where i.place_id = p.id) then 'photo' end,
      case when p.kind is null then 'kind' end,
      case when p.nearest_mrt is null then 'mrt' end,
      case when p.postal_code is null then 'postal code' end,
      case when p.opening_hours is null then 'opening hours' end,
      case when p.website is null then 'website' end
    ], null)
  from public.places p
  where public.is_admin() and p.name not like 'SAMPLE%'
  order by p.name;
$$;
revoke all on function public.admin_place_gaps() from public, anon;
grant execute on function public.admin_place_gaps() to authenticated, service_role;

-- v4 release 3 (ADR-065): the welcome screens.
--   interest_catalogue   the interest list as data, so a new one needs no app update
--   profile_private      gains gender and home area; all three can be changed or deleted
--   not_for_me           "Not for me" on a place, an event or a whole kind: private to its owner
-- Additive: nothing is dropped, and what people already gave us stays.

-- The list ---------------------------------------------------------------------------------------
create table if not exists public.interest_catalogue (
  key text primary key check (key ~ '^[a-z_]{2,30}$'),
  label text not null check (char_length(label) between 2 and 40),
  section text not null check (char_length(section) between 2 and 40),
  also text[] not null default '{}',
  related text[] not null default '{}',
  kinds text[] not null default '{}',
  sure_kinds text[] not null default '{}',
  proof text[] not null default '{}',
  adults_only boolean not null default false,
  first_order smallint,
  sort_order int not null default 1000,
  image_path text check (image_path is null or image_path ~ '^[a-z0-9_-]+\.(jpg|webp)$'),
  image_credit text,
  image_source_url text check (image_source_url is null or image_source_url ~ '^https://'),
  active boolean not null default true,
  -- A photo is never shown without saying whose it is.
  constraint interest_catalogue_credit check (image_path is null or (image_credit is not null and image_source_url is not null))
);
alter table public.interest_catalogue enable row level security;
drop policy if exists interest_catalogue_read on public.interest_catalogue;
create policy interest_catalogue_read on public.interest_catalogue for select to anon, authenticated using (active);
revoke all on public.interest_catalogue from anon, authenticated;
grant select on public.interest_catalogue to anon, authenticated;
grant all on public.interest_catalogue to service_role;

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('interest-images', 'interest-images', true, 40960, array['image/jpeg', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;

-- Up to 50 interests, typed ones included ----------------------------------------------------------
create or replace function public.interest_keys_ok(keys text[])
returns boolean language sql immutable as $$
  select cardinality(keys) <= 50
     and coalesce((select bool_and(k ~ '^[a-z_]{2,30}$') from unnest(keys) k), true)
     and cardinality(keys) = (select count(distinct k) from unnest(keys) k);
$$;
-- Listings used the same check for their tags and keep their own limit of 15.
alter table public.opportunities drop constraint if exists opportunities_tags_few;
alter table public.opportunities add constraint opportunities_tags_few check (cardinality(tags) <= 15);

create or replace function public.custom_interests_ok(xs text[])
returns boolean language sql immutable set search_path = public as $$
  select coalesce(array_length(xs, 1), 0) <= 20
     and not exists (
       select 1 from unnest(xs) x
       where x is null or char_length(btrim(x)) not between 2 and 30 or x <> btrim(x)
     )
     and (select count(distinct lower(x)) from unnest(xs) x) = coalesce(array_length(xs, 1), 0)
$$;
alter table public.profiles drop constraint if exists profiles_interests_total;
alter table public.profiles add constraint profiles_interests_total
  check (cardinality(interests) + cardinality(custom_interests) <= 50);

-- Birth year, gender and area: owner only ----------------------------------------------------------
alter table public.profile_private alter column birth_year drop not null;
alter table public.profile_private
  add column if not exists gender text check (gender in ('woman', 'man', 'another', 'prefer_not_to_say')),
  add column if not exists home_area text,
  -- The year under-18 protection ends, kept when someone who gave a teenager's birth year changes
  -- or deletes it, so the protection cannot be switched off by typing another year.
  add column if not exists under18_until smallint;
alter table public.profile_private drop constraint if exists profile_private_area_ok;
-- A town, never an address: only these names fit (HOME_AREAS in packages/shared/src/aiplanner/areas.ts).
alter table public.profile_private add constraint profile_private_area_ok check (home_area is null or home_area in (
  'Ang Mo Kio', 'Bedok', 'Bishan', 'Bukit Batok', 'Bukit Merah', 'Bukit Panjang', 'Bukit Timah', 'Changi',
  'Choa Chu Kang', 'Clementi', 'Downtown Core', 'Geylang', 'Hougang', 'Jurong East', 'Jurong West',
  'Kallang', 'Marine Parade', 'Newton', 'Novena', 'Orchard', 'Outram', 'Pasir Ris', 'Punggol',
  'Queenstown', 'River Valley', 'Rochor', 'Sembawang', 'Sengkang', 'Serangoon', 'Tampines', 'Tanglin',
  'Tengah', 'Toa Payoh', 'Woodlands', 'Yishun'));

-- Visitors never had a row to read; now they cannot ask either.
revoke all on public.profile_private from anon;

-- 'teen' or 'adult'; null when there is nothing to go on, which every caller treats as a teen.
create or replace function public.age_band_of(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
      when under18_until > extract(year from now())::int then 'teen'
      when birth_year is null then null
      when extract(year from now())::int - birth_year >= 19 then 'adult'
      else 'teen' end
  from profile_private where user_id = p_user;
$$;
revoke execute on function public.age_band_of(uuid) from public, anon, authenticated;

create or replace function public.birth_year_ok(p_year int)
returns boolean language sql stable set search_path = public as $$
  select p_year between extract(year from now())::int - 100 and extract(year from now())::int - 13;
$$;
revoke execute on function public.birth_year_ok(int) from public, anon, authenticated;

-- Everything on the page at once; null deletes. Returns the age band.
create or replace function public.set_my_basics(p_birth_year int, p_gender text, p_area text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  y int := extract(year from now())::int;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_birth_year is not null and not birth_year_ok(p_birth_year) then
    raise exception 'Enter a real birth year. You need to be 13 or older.' using errcode = '22023';
  end if;
  insert into profile_private as t (user_id, birth_year, gender, home_area, under18_until)
    values (me, p_birth_year, p_gender, p_area,
            case when y - p_birth_year < 19 then p_birth_year + 19 end)
  on conflict (user_id) do update set
    birth_year = excluded.birth_year, gender = excluded.gender, home_area = excluded.home_area,
    -- The later of the two, counting the year being replaced. Over once it has passed.
    under18_until = (select max(v) from (values
        (t.under18_until), (excluded.under18_until),
        (case when y - t.birth_year < 19 then (t.birth_year + 19)::smallint end)) as c(v)
      where v > y);
  -- Someone who is no longer known to be an adult keeps no adults-only interest.
  if coalesce(age_band_of(me), 'teen') <> 'adult' then
    update profiles p set interests = array(select k from unnest(p.interests) k
        where k not in (select key from interest_catalogue where adults_only))
      where p.id = me and p.interests && array(select key from interest_catalogue where adults_only);
  end if;
  return public.age_band_of(me);
end $$;
revoke execute on function public.set_my_basics(int, text, text) from public, anon;
grant execute on function public.set_my_basics(int, text, text) to authenticated;

-- The older one-time call keeps working for apps that have not updated.
create or replace function public.set_my_birth_year(p_year int)
returns text language plpgsql security definer set search_path = public as $$
declare mine profile_private;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into mine from profile_private where user_id = auth.uid();
  if mine.birth_year is not null then
    raise exception 'Your birth year is already set. Change it in your profile.' using errcode = '23505';
  end if;
  if p_year is null then
    raise exception 'Enter a real birth year. You need to be 13 or older.' using errcode = '22023';
  end if;
  return set_my_basics(p_year, mine.gender, mine.home_area);
end $$;
revoke execute on function public.set_my_birth_year(int) from public, anon;
grant execute on function public.set_my_birth_year(int) to authenticated;

-- Sign-up in one step, so an account never exists without its birth year.
create or replace function public.create_my_profile(
  p_username text, p_display_name text, p_birth_year int, p_gender text default null, p_area text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_birth_year is null or not birth_year_ok(p_birth_year) then
    raise exception 'Enter a real birth year. You need to be 13 or older.' using errcode = '22023';
  end if;
  insert into profiles (id, username, display_name, age_confirmed_at)
    values (auth.uid(), p_username, p_display_name, now());
  perform set_my_basics(p_birth_year, p_gender, p_area);
end $$;
revoke execute on function public.create_my_profile(text, text, int, text, text) from public, anon;
grant execute on function public.create_my_profile(text, text, int, text, text) to authenticated;

-- First dates and speed-friending are for adults. Runs with the owner's rights: it reads the band.
create or replace function public.profile_interests_age()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(age_band_of(new.id), 'teen') <> 'adult' and exists (
      select 1 from interest_catalogue c where c.adults_only and c.key = any (new.interests)
        and (tg_op = 'INSERT' or not c.key = any (old.interests))) then
    raise exception 'That one is for people aged 18 and over' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function public.profile_interests_age() from public, anon, authenticated;
drop trigger if exists profiles_interests_age on public.profiles;
create trigger profiles_interests_age before insert or update of interests on public.profiles
  for each row execute function public.profile_interests_age();

-- "Not for me" ---------------------------------------------------------------------------------------
create table if not exists public.not_for_me (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  place_id uuid references public.places on delete cascade,
  opportunity_id uuid references public.opportunities on delete cascade,
  kind text check (kind ~ '^[a-z_]{2,30}$'),
  created_at timestamptz not null default now(),
  constraint not_for_me_one check (num_nonnulls(place_id, opportunity_id, kind) = 1)
);
create unique index if not exists not_for_me_place on public.not_for_me (user_id, place_id) where place_id is not null;
create unique index if not exists not_for_me_event on public.not_for_me (user_id, opportunity_id) where opportunity_id is not null;
create unique index if not exists not_for_me_kind on public.not_for_me (user_id, kind) where kind is not null;
create index if not exists not_for_me_place_fk on public.not_for_me (place_id);
create index if not exists not_for_me_event_fk on public.not_for_me (opportunity_id);
alter table public.not_for_me enable row level security;
drop policy if exists not_for_me_own on public.not_for_me;
create policy not_for_me_own on public.not_for_me for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.not_for_me from anon, authenticated;
grant select, insert, delete on public.not_for_me to authenticated;
grant all on public.not_for_me to service_role;

-- The data download ----------------------------------------------------------------------------------
alter function public.export_my_data() rename to export_my_data_v11;
revoke execute on function public.export_my_data_v11() from public, anon, authenticated;
grant execute on function public.export_my_data_v11() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v11()
    || jsonb_build_object(
      'private_details', (select jsonb_build_object('birth_year', birth_year, 'gender', gender,
          'area', home_area, 'under_18_protection_until', under18_until)
        from profile_private where user_id = auth.uid()),
      'not_for_me', (select coalesce(jsonb_agg(jsonb_build_object('place', p.name, 'event', o.title,
          'kind', n.kind, 'on', n.created_at::date) order by n.created_at), '[]')
        from not_for_me n left join places p on p.id = n.place_id
          left join opportunities o on o.id = n.opportunity_id where n.user_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

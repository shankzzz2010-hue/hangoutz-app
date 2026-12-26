-- Radar (v4 release 6, ADR-068): where new things come from. Finds from people, official pages and
-- our own research wait here as drafts. Nothing goes live until an admin approves it.
-- Every table below is closed to the API; people and admins go through the functions.

-- Weekly and monthly things have no start date but do have a "when". Without it they read as
-- "Dates to be confirmed".
alter table public.opportunities add column if not exists when_text text
  check (char_length(btrim(when_text)) between 3 and 120);
grant select (when_text) on public.opportunities to anon, authenticated;

create table if not exists public.radar_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  kind text not null default 'other' check (kind in
    ('agency', 'museum', 'theatre', 'library', 'mall', 'attraction', 'organiser', 'other')),
  url text not null unique check (url ~ '^https://[^\s<>"]{4,}$' and char_length(url) <= 508),
  -- manual: a person opens it. The others are read by the weekly check.
  how text not null default 'manual' check (how in ('manual', 'ics', 'rss', 'jsonld')),
  active boolean not null default false,
  -- When somebody read this site's terms and robots.txt, and what they said.
  terms_checked_on date,
  terms_note text check (char_length(terms_note) <= 300),
  last_run_at timestamptz,
  last_status text check (char_length(last_status) <= 200),
  last_found int,
  created_at timestamptz not null default now(),
  -- Nothing is read automatically before somebody has read its terms.
  check (not active or (how <> 'manual' and terms_checked_on is not null))
);

create table if not exists public.radar_drafts (
  id uuid primary key default gen_random_uuid(),
  -- Stable, so loading or finding the same thing twice changes nothing.
  key text not null unique check (char_length(key) between 3 and 200),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'skipped', 'expired')),
  origin text not null check (origin in ('research', 'source', 'person')),
  source_id uuid references public.radar_sources on delete set null,
  target text not null default 'place' check (target in ('place', 'event')),
  name text not null check (char_length(btrim(name)) between 2 and 140),
  why text check (char_length(btrim(why)) between 10 and 160),
  description text check (char_length(description) <= 2000),
  category text check (char_length(category) <= 40),
  kind text references public.place_kinds (key) on update cascade on delete set null,
  -- The place it is at, when we already have it.
  place_id uuid references public.places on delete set null,
  location_name text check (char_length(location_name) <= 140),
  address text check (char_length(address) <= 200),
  postal_code text check (postal_code ~ '^\d{6}$'),
  area text check (char_length(area) <= 40),
  region text check (region in ('central', 'east', 'north', 'north-east', 'west')),
  lat double precision check (lat between 1.15 and 1.48),
  lng double precision check (lng between 103.59 and 104.1),
  starts_on date,
  ends_on date check (ends_on >= starts_on),
  opened_on date,
  when_text text check (char_length(when_text) <= 120),
  price_type text check (price_type in ('free', 'paid', 'donation', 'varies')),
  price_min numeric check (price_min >= 0),
  price_max numeric check (price_max >= price_min),
  price_text text check (char_length(price_text) <= 120),
  minimum_age int check (minimum_age between 0 and 99),
  hidden_gem boolean not null default false,
  source_url text check (source_url ~ '^https://[^\s<>"]{4,}$' and char_length(source_url) <= 508),
  source_name text check (char_length(source_name) <= 120),
  checked_on date,
  -- A freely licensed photo we have looked at, already in our own bucket (place-photos for a place,
  -- listing-images for an event). A 640px copy lives at thumbs/<photo_path>.
  photo_path text check (photo_path ~ '^radar/[a-z0-9-]{2,120}\.jpg$'),
  photo_credit text check (char_length(photo_credit) <= 200),
  photo_source_url text check (photo_source_url ~ '^https://commons\.wikimedia\.org/[^\s<>"]{4,}$' and char_length(photo_source_url) <= 700),
  finder_id uuid references public.profiles on delete set null,
  credit boolean not null default false,
  made_place_id uuid references public.places on delete set null,
  made_opportunity_id uuid references public.opportunities on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (photo_path is null or (photo_credit is not null and photo_source_url is not null))
);
create index if not exists radar_drafts_status_idx on public.radar_drafts (status, created_at);
create index if not exists radar_drafts_finder_idx on public.radar_drafts (finder_id);
create index if not exists radar_drafts_source_idx on public.radar_drafts (source_id);
create index if not exists radar_drafts_place_idx on public.radar_drafts (place_id);
create index if not exists radar_drafts_kind_idx on public.radar_drafts (kind);
create index if not exists radar_drafts_made_place_idx on public.radar_drafts (made_place_id);
create index if not exists radar_drafts_made_opp_idx on public.radar_drafts (made_opportunity_id);
drop trigger if exists radar_drafts_profanity on public.radar_drafts;
create trigger radar_drafts_profanity before insert or update on public.radar_drafts
  for each row execute function public.reject_profanity('name', 'why', 'description');

-- People whose finds go to the top of the queue. Still reviewed like any other.
create table if not exists public.radar_scouts (
  user_id uuid primary key references public.profiles on delete cascade,
  added_at timestamptz not null default now()
);

-- What people looked for and we did not have. No user, no time of day, nothing typed in full.
create table if not exists public.radar_missing (
  words text not null check (words ~ '^[a-z][a-z'' &-]{2,39}$'),
  area text not null default '' check (area ~ '^[A-Za-z'' -]{0,40}$'),
  times int not null default 1,
  last_on date not null default ((now() at time zone 'Asia/Singapore')::date),
  primary key (words, area)
);

-- One row a run. The id is the single-use ticket the database hands to the reader function, so
-- there is no stored password for it.
create table if not exists public.radar_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  claimed_at timestamptz,
  found int not null default 0
);

alter table public.radar_sources enable row level security;
alter table public.radar_drafts enable row level security;
alter table public.radar_scouts enable row level security;
alter table public.radar_missing enable row level security;
alter table public.radar_runs enable row level security;
revoke all on public.radar_sources, public.radar_drafts, public.radar_scouts, public.radar_missing,
  public.radar_runs from public, anon, authenticated;
grant select, insert, update, delete on public.radar_sources, public.radar_drafts,
  public.radar_scouts, public.radar_missing, public.radar_runs to service_role;

-- "Found something new?" -----------------------------------------------------------------------------
create or replace function public.send_find(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  nm text := btrim(regexp_replace(coalesce(p ->> 'name', ''), '\s+', ' ', 'g'));
  line text := nullif(btrim(regexp_replace(coalesce(p ->> 'why', ''), '\s+', ' ', 'g')), '');
  link text := nullif(btrim(coalesce(p ->> 'link', '')), '');
  made uuid;
begin
  if me is null or not exists (select 1 from profiles where id = me) then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if char_length(nm) not between 2 and 80 then
    raise exception 'a name must be 2 to 80 characters' using errcode = '22023';
  end if;
  if line is null or char_length(line) not between 10 and 160 then
    raise exception 'say why it is worth going, in 10 to 160 characters' using errcode = '22023';
  end if;
  if link is not null and (link !~ '^https://[^\s<>"]{4,}$' or char_length(link) > 508) then
    raise exception 'the link must start with https://' using errcode = '22023';
  end if;
  if link is null and nullif(btrim(coalesce(p ->> 'address', '')), '') is null then
    raise exception 'add where it is, or a link' using errcode = '22023';
  end if;
  perform count_action(me, 'find', 10, 'that is 10 finds today; try again tomorrow');
  insert into radar_drafts (key, origin, target, name, why, location_name, address, postal_code,
    area, region, lat, lng, source_url, finder_id, credit)
  values ('person:' || gen_random_uuid(), 'person', 'place', nm, line,
    left(nullif(btrim(p ->> 'location'), ''), 140), left(nullif(btrim(p ->> 'address'), ''), 200),
    case when p ->> 'postal_code' ~ '^\d{6}$' then p ->> 'postal_code' end,
    left(nullif(btrim(p ->> 'area'), ''), 40),
    case when p ->> 'region' in ('central', 'east', 'north', 'north-east', 'west') then p ->> 'region' end,
    (p ->> 'lat')::double precision, (p ->> 'lng')::double precision,
    link, me, coalesce((p ->> 'credit')::boolean, false))
  returning id into made;
  return made;
end $$;

create or replace function public.my_finds()
returns table (id uuid, name text, why text, status text, sent_on date, place_id uuid, opportunity_id uuid)
language sql stable security definer set search_path = public as $$
  select d.id, d.name, d.why, d.status, d.created_at::date, d.made_place_id, d.made_opportunity_id
  from radar_drafts d where d.finder_id = auth.uid() order by d.created_at desc limit 100;
$$;

create or replace function public.withdraw_find(p_id uuid)
returns void language sql security definer set search_path = public as $$
  delete from radar_drafts where id = p_id and finder_id = auth.uid() and status = 'waiting';
$$;

-- "Found by Mei". Only when they asked for it. A name that belongs to someone under 18, or to
-- someone who gave no age, is shown to their friends only.
create or replace function public.found_by(p_place uuid default null, p_opportunity uuid default null)
returns text language sql stable security definer set search_path = public as $$
  select pr.display_name
  from radar_drafts d join profiles pr on pr.id = d.finder_id
  where d.status = 'approved' and d.credit
    and (d.made_place_id = p_place or d.made_opportunity_id = p_opportunity)
    and (auth.uid() is null or not blocked_pair(auth.uid(), d.finder_id))
    and (d.finder_id = auth.uid()
      or age_band_of(d.finder_id) = 'adult'
      or exists (select 1 from friendships f where f.status = 'accepted'
           and ((f.requester_id = auth.uid() and f.addressee_id = d.finder_id)
             or (f.addressee_id = auth.uid() and f.requester_id = d.finder_id))))
  order by d.decided_at limit 1;
$$;

-- What we did not have ---------------------------------------------------------------------------------
create or replace function public.note_missing(p_words text, p_area text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  w text := btrim(regexp_replace(lower(coalesce(p_words, '')), '\s+', ' ', 'g'));
  a text := btrim(coalesce(p_area, ''));
begin
  -- Only a short, plain name of a thing. Anything that could be about a person is dropped.
  if w !~ '^[a-z][a-z'' &-]{2,39}$' or array_length(string_to_array(w, ' '), 1) > 5
     or w ~ '\m(i|im|me|my|we|our|he|she|his|her|with|for|from|at|birthday|home|house|school|call)\M'
     or public.contains_profanity(w) then
    return;
  end if;
  if a !~ '^[A-Za-z'' -]{0,40}$' then a := ''; end if;
  if auth.uid() is not null then
    begin
      perform count_action(auth.uid(), 'missing', 20, 'enough for today');
    exception when others then return;
    end;
  end if;
  insert into radar_missing (words, area) values (w, a)
  on conflict (words, area) do update
    set times = radar_missing.times + 1, last_on = excluded.last_on;
end $$;

-- The weekly check -------------------------------------------------------------------------------------
create or replace function public.radar_tidy()
returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Singapore')::date;
begin
  update radar_drafts set status = 'expired', decided_at = now()
    where status = 'waiting' and coalesce(ends_on, starts_on) < today
      and (ends_on is not null or target = 'event');
  delete from radar_missing where last_on < today - 90;
  delete from radar_runs where started_at < now() - interval '1 year';
  -- What somebody sent and we did not use is not kept.
  delete from radar_drafts where origin = 'person' and status in ('skipped', 'expired')
    and decided_at < now() - interval '90 days';
end $$;

create or replace function public.radar_start()
returns uuid language plpgsql security definer set search_path = public as $$
declare run uuid;
begin
  perform radar_tidy();
  if not exists (select 1 from radar_sources where active) then return null; end if;
  insert into radar_runs default values returning id into run;
  if exists (select 1 from pg_extension where extname = 'pg_net') then
    execute 'select net.http_post(url := $1, body := $2)'
      using 'https://zoperlheeybkwkvmbncj.supabase.co/functions/v1/radar-run',
        jsonb_build_object('run', run);
  end if;
  return run;
end $$;

-- The reader function trades its ticket for the list of sources, once, within ten minutes.
create or replace function public.radar_claim(p_run uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update radar_runs set claimed_at = now()
    where id = p_run and claimed_at is null and started_at > now() - interval '10 minutes';
  if not found then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'url', url, 'how', how)
      order by last_run_at nulls first), '[]') from radar_sources where active);
end $$;

create or replace function public.radar_report(p_run uuid, p_source uuid, p_status text, p_drafts jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  src radar_sources;
  d jsonb;
  n int := 0;
  k int;
begin
  if not exists (select 1 from radar_runs where id = p_run and claimed_at > now() - interval '15 minutes') then
    raise exception 'no such run' using errcode = '42501';
  end if;
  select * into src from radar_sources where id = p_source and active;
  if not found then return 0; end if;
  for d in select x from jsonb_array_elements(coalesce(p_drafts, '[]')) x limit 20 loop
    begin
      insert into radar_drafts (key, origin, source_id, target, name, location_name, starts_on, ends_on,
        price_type, price_min, price_max, source_url, source_name, checked_on)
      values ('source:' || src.id || ':' || md5(d ->> 'key'), 'source', src.id, 'event',
        left(btrim(d ->> 'name'), 140), left(nullif(btrim(d ->> 'location'), ''), 140),
        (d ->> 'starts_on')::date, (d ->> 'ends_on')::date,
        d ->> 'price_type', (d ->> 'price_min')::numeric, (d ->> 'price_max')::numeric,
        coalesce(d ->> 'url', src.url), src.name, (now() at time zone 'Asia/Singapore')::date)
      on conflict (key) do nothing;
      get diagnostics k = row_count;
      n := n + k;
    exception when others then null; -- one bad entry never stops the rest
    end;
  end loop;
  update radar_sources set last_run_at = now(), last_status = left(p_status, 200), last_found = n where id = src.id;
  update radar_runs r set found = r.found + n where r.id = p_run;
  return n;
end $$;

-- The review -------------------------------------------------------------------------------------------
create or replace function public.radar_queue()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return coalesce((select jsonb_agg(
      to_jsonb(d) - 'finder_id' - 'key' || jsonb_build_object(
        'scout', s.user_id is not null,
        'credit_name', case when d.credit then pr.display_name end,
        'place_name', p.name,
        'place_photo', p.photo_path,
        'source_list', src.name)
      order by (s.user_id is not null) desc, d.created_at, d.name)
    from radar_drafts d
    left join radar_scouts s on s.user_id = d.finder_id
    left join profiles pr on pr.id = d.finder_id
    left join places p on p.id = d.place_id
    left join radar_sources src on src.id = d.source_id
    where d.status = 'waiting'
      and (coalesce(d.ends_on, d.starts_on) is null
        or (d.ends_on is null and d.target = 'place')
        or coalesce(d.ends_on, d.starts_on) >= (now() at time zone 'Asia/Singapore')::date)), '[]');
end $$;

create or replace function public._free_slug(p_name text, p_table text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  base text := left(coalesce(nullif(trim(both '-' from regexp_replace(lower(p_name), '[^a-z0-9]+', '-', 'g')), ''), 'find'), 60);
  s text := trim(both '-' from base);
  taken boolean;
begin
  loop
    if p_table = 'places' then select exists (select 1 from places where slug = s) into taken;
    else select exists (select 1 from opportunities where slug = s) into taken; end if;
    exit when not taken;
    s := trim(both '-' from base) || '-' || substr(md5(random()::text), 1, 5);
  end loop;
  return s;
end $$;

-- Save changes to a waiting draft. Only these fields; never who sent it or where it came from.
create or replace function public.radar_edit(p_id uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  d radar_drafts;
  allowed text[] := array['target', 'name', 'why', 'description', 'category', 'kind', 'location_name',
    'address', 'postal_code', 'area', 'region', 'lat', 'lng', 'starts_on', 'ends_on', 'opened_on',
    'when_text', 'price_type', 'price_min', 'price_max', 'price_text', 'minimum_age', 'hidden_gem',
    'source_url', 'source_name'];
  clean jsonb;
begin
  perform require_admin();
  select * into d from radar_drafts where id = p_id and status = 'waiting' for update;
  if not found then raise exception 'that draft is not waiting any more' using errcode = 'P0002'; end if;
  select coalesce(jsonb_object_agg(e.key, case when e.value = '""'::jsonb then 'null'::jsonb else e.value end), '{}')
    into clean from jsonb_each(coalesce(p_patch, '{}')) e where e.key = any (allowed);
  -- The photo sits in the bucket for the kind of thing it was.
  if clean ->> 'target' <> d.target then d.photo_path := null; end if;
  d := jsonb_populate_record(d, clean);
  update radar_drafts set (target, name, why, description, category, kind, location_name, address,
      postal_code, area, region, lat, lng, starts_on, ends_on, opened_on, when_text, price_type,
      price_min, price_max, price_text, minimum_age, hidden_gem, source_url, source_name, photo_path, checked_on)
    = (d.target, d.name, d.why, d.description, d.category, d.kind, d.location_name, d.address,
      d.postal_code, d.area, d.region, d.lat, d.lng, d.starts_on, d.ends_on, d.opened_on, d.when_text,
      d.price_type, d.price_min, d.price_max, d.price_text, d.minimum_age, coalesce(d.hidden_gem, false),
      d.source_url, d.source_name, d.photo_path, (now() at time zone 'Asia/Singapore')::date)
    where id = p_id;
end $$;

create or replace function public.radar_skip(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  update radar_drafts set status = 'skipped', decided_at = now() where id = p_id and status = 'waiting';
end $$;

-- Puts one draft live: a new place, a new listing, or facts about a place we already have.
create or replace function public.radar_approve(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  d radar_drafts;
  at places;
  body text;
  band int;
  new_place uuid;
  new_opp uuid;
  today date := (now() at time zone 'Asia/Singapore')::date;
begin
  perform require_admin();
  select * into d from radar_drafts where id = p_id and status = 'waiting' for update;
  if not found then raise exception 'that draft is not waiting any more' using errcode = 'P0002'; end if;
  if d.source_url is null then
    raise exception 'add the official page first' using errcode = '22023';
  end if;
  if d.why is null then
    raise exception 'write one line on why it is worth going first' using errcode = '22023';
  end if;
  if d.place_id is not null then select * into at from places where id = d.place_id; end if;
  body := concat_ws(E'\n\n', nullif(btrim(coalesce(d.description, d.why)), ''),
    nullif(concat_ws(E'\n',
      case when d.target = 'place' and d.when_text is not null then 'When: ' || d.when_text end,
      case when d.price_text is not null and d.price_text <> 'Free' then 'Price: ' || d.price_text end,
      case when d.target = 'place' and d.minimum_age is not null then 'For ages ' || d.minimum_age || ' and up.' end), ''));

  if d.target = 'place' and at.id is null then
    if d.lat is null or d.lng is null or d.address is null or d.area is null or d.region is null then
      raise exception 'pick where it is first' using errcode = '22023';
    end if;
    if d.category is null or d.category not in ('cafe', 'hawker', 'restaurant', 'dessert', 'workshop',
        'outdoor', 'museum', 'sport', 'shopping', 'event', 'other') then
      raise exception 'pick what kind of place it is first' using errcode = '22023';
    end if;
    band := case when d.price_type in ('free', 'donation') or d.price_max = 0 then 0
      when coalesce(d.price_max, d.price_min) is null then null
      when coalesce(d.price_max, d.price_min) <= 10 then 1 when coalesce(d.price_max, d.price_min) <= 25 then 2
      when coalesce(d.price_max, d.price_min) <= 50 then 3 when coalesce(d.price_max, d.price_min) <= 75 then 4 else 5 end;
    if band is null then raise exception 'check the price first' using errcode = '22023'; end if;
    if exists (select 1 from places where lower(name) = lower(d.name) and status = 'active'
        and abs(lat - d.lat) < 0.0015 and abs(lng - d.lng) < 0.0015) then
      raise exception 'we already have that place' using errcode = '23505';
    end if;
    insert into places (name, slug, category, kind, description, address, postal_code, area, region,
      lat, lng, price_band, website, status, last_verified_at,
      adults_only)
    values (d.name, _free_slug(d.name, 'places'), d.category, d.kind, body, d.address, d.postal_code,
      d.area, d.region, d.lat, d.lng, band, d.source_url, 'active', coalesce(d.checked_on, today),
      coalesce(d.minimum_age >= 18, false))
    returning id into new_place;
  elsif d.target = 'place' then
    new_place := at.id;
    update places set last_verified_at = coalesce(d.checked_on, today) where id = at.id;
  else
    if d.category is null or not exists (select 1 from opportunity_categories where key = d.category) then
      raise exception 'pick a category first' using errcode = '22023';
    end if;
    if d.starts_on is null and d.ends_on is null and d.when_text is null then
      raise exception 'say when it is first' using errcode = '22023';
    end if;
    insert into opportunities (title, slug, type, category, description, organiser_name, place_id,
      location_name, address, area, postal_code, lat, lng, starts_at, ends_at, when_text,
      price_type, price_min, price_max, external_information_url, minimum_age, status,
      source_type, source_url, verified_at)
    values (d.name, _free_slug(d.name, 'opportunities'), 'event', d.category, body,
      coalesce(d.source_name, 'See the official page'), at.id,
      coalesce(d.location_name, at.name), coalesce(d.address, at.address), coalesce(d.area, at.area),
      coalesce(d.postal_code, at.postal_code), coalesce(d.lat, at.lat), coalesce(d.lng, at.lng),
      d.starts_on::timestamp at time zone 'Asia/Singapore',
      (d.ends_on + time '23:59') at time zone 'Asia/Singapore', d.when_text,
      d.price_type, case when d.price_type = 'paid' then d.price_min end,
      case when d.price_type = 'paid' then d.price_max end,
      d.source_url, d.minimum_age, 'published', 'external', d.source_url,
      coalesce(d.checked_on, today)::timestamp at time zone 'Asia/Singapore')
    returning id into new_opp;
  end if;

  if d.photo_path is not null and new_opp is not null then
    update opportunities set image_path = d.photo_path, image_credit = d.photo_credit,
      image_source_url = d.photo_source_url where id = new_opp;
  elsif d.photo_path is not null and not exists (select 1 from place_images where place_id = new_place) then
    insert into place_images (place_id, storage_path, is_primary, credit, source_url, source)
    values (new_place, d.photo_path, true, d.photo_credit, d.photo_source_url, 'commons');
  end if;
  if new_place is not null then
    insert into discovery_facts (place_id, common, opened_on, why, source_url, hidden_gem, checked_on)
    values (new_place, false, d.opened_on, d.why, d.source_url, d.hidden_gem, coalesce(d.checked_on, today))
    on conflict (place_id) do update set opened_on = coalesce(excluded.opened_on, discovery_facts.opened_on),
      why = excluded.why, source_url = excluded.source_url, hidden_gem = excluded.hidden_gem, checked_on = excluded.checked_on;
  else
    insert into discovery_facts (opportunity_id, opened_on, why, source_url, hidden_gem, checked_on)
    values (new_opp, d.opened_on, d.why, d.source_url, d.hidden_gem, coalesce(d.checked_on, today));
  end if;
  update radar_drafts set status = 'approved', decided_at = now(), made_place_id = new_place,
    made_opportunity_id = new_opp where id = d.id;
  return jsonb_build_object('place_id', new_place, 'opportunity_id', new_opp);
end $$;

-- Anything nobody has checked for 90 days, oldest first.
create or replace function public.radar_rechecks(p_limit int default 10)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cutoff date := (now() at time zone 'Asia/Singapore')::date - 90;
begin
  perform require_admin();
  return (with due as (
    select 'place' as kind, p.id, p.name, p.area, p.address, p.description, p.photo_path as photo,
      coalesce(f.source_url, p.website) as source_url,
      greatest(p.last_verified_at, f.checked_on, p.created_at::date) as checked
    from places p left join discovery_facts f on f.place_id = p.id
    where p.status = 'active' and p.name not like 'SAMPLE%'
      and greatest(p.last_verified_at, f.checked_on, p.created_at::date) < cutoff
    union all
    select 'event', o.id, o.title, o.area, o.address, o.description, null,
      coalesce(f.source_url, o.source_url, o.external_information_url),
      greatest(o.verified_at::date, f.checked_on, o.created_at::date)
    from opportunities o left join discovery_facts f on f.opportunity_id = o.id
    where o.status = 'published' and o.audience = 'public' and not o.is_sample and o.type <> 'project'
      and greatest(o.verified_at::date, f.checked_on, o.created_at::date) < cutoff)
    select jsonb_build_object('total', (select count(*) from due),
      'items', coalesce((select jsonb_agg(to_jsonb(x) order by x.checked, x.name)
        from (select * from due order by checked, name limit least(greatest(p_limit, 1), 50)) x), '[]')));
end $$;

create or replace function public.radar_recheck(p_kind text, p_id uuid, p_still_true boolean)
returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Singapore')::date;
begin
  perform require_admin();
  if p_kind = 'place' then
    -- Closed, not deleted: hearts and past plans keep their place.
    update places set last_verified_at = today, status = case when p_still_true then status else 'closed' end where id = p_id;
    update discovery_facts set checked_on = today where place_id = p_id and p_still_true;
  elsif p_kind = 'event' then
    update opportunities set verified_at = now(), status = case when p_still_true then status else 'archived' end
      where id = p_id and status = 'published';
    update discovery_facts set checked_on = today where opportunity_id = p_id and p_still_true;
  else raise exception 'place or event' using errcode = '22023'; end if;
end $$;

create or replace function public.radar_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare monday timestamptz := date_trunc('week', now() at time zone 'Asia/Singapore') at time zone 'Asia/Singapore';
begin
  perform require_admin();
  return jsonb_build_object(
    'goal', 15,
    'this_week', (select count(*) from radar_drafts where status = 'approved' and decided_at >= monday),
    'last_week', (select count(*) from radar_drafts where status = 'approved'
       and decided_at >= monday - interval '7 days' and decided_at < monday),
    'waiting', (select count(*) from radar_drafts where status = 'waiting'),
    -- Shown once it has been looked for three times, so one person's search is never on the list.
    'missing', (select coalesce(jsonb_agg(jsonb_build_object('words', words, 'area', area, 'times', times)
       order by times desc, words), '[]')
       from (select * from radar_missing where times >= 3 order by times desc, words limit 30) m),
    'sources', (select coalesce(jsonb_agg(to_jsonb(s) order by s.active desc, s.name), '[]') from radar_sources s),
    'scouts', (select coalesce(jsonb_agg(p.username order by p.username), '[]')
       from radar_scouts s join profiles p on p.id = s.user_id));
end $$;

create or replace function public.radar_set_scout(p_username text, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  perform require_admin();
  select id into who from profiles where lower(username::text) = lower(btrim(p_username, ' @'));
  if who is null then raise exception 'nobody has that username' using errcode = 'P0002'; end if;
  if p_on then insert into radar_scouts (user_id) values (who) on conflict do nothing;
  else delete from radar_scouts where user_id = who; end if;
end $$;

create or replace function public.radar_save_source(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare made uuid;
begin
  perform require_admin();
  insert into radar_sources (name, kind, url, how, active, terms_checked_on, terms_note)
  values (btrim(p ->> 'name'), coalesce(p ->> 'kind', 'other'), btrim(p ->> 'url'), coalesce(p ->> 'how', 'manual'),
    coalesce((p ->> 'active')::boolean, false), (p ->> 'terms_checked_on')::date, nullif(btrim(p ->> 'terms_note'), ''))
  on conflict (url) do update set name = excluded.name, kind = excluded.kind, how = excluded.how,
    active = excluded.active, terms_checked_on = excluded.terms_checked_on, terms_note = excluded.terms_note
  returning id into made;
  return made;
end $$;

-- Who may call what -------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['send_find(jsonb)', 'my_finds()', 'withdraw_find(uuid)', 'found_by(uuid, uuid)',
    'note_missing(text, text)', 'radar_queue()', 'radar_edit(uuid, jsonb)', 'radar_skip(uuid)',
    'radar_approve(uuid)', 'radar_rechecks(int)', 'radar_recheck(text, uuid, boolean)', 'radar_overview()',
    'radar_set_scout(text, boolean)', 'radar_save_source(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  foreach f in array array['radar_tidy()', 'radar_start()', 'radar_claim(uuid)',
    'radar_report(uuid, uuid, text, jsonb)', '_free_slug(text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
grant execute on function public.found_by(uuid, uuid) to anon;

-- Your own copy of your data ------------------------------------------------------------------------------
alter function public.export_my_data() rename to export_my_data_v14;
revoke execute on function public.export_my_data_v14() from public, anon, authenticated;
grant execute on function public.export_my_data_v14() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v14() || jsonb_build_object(
    'finds', (select coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'why', d.why, 'where', d.address,
         'link', d.source_url, 'show_my_name', d.credit, 'state', d.status, 'on', d.created_at::date)
         order by d.created_at), '[]') from radar_drafts d where d.finder_id = auth.uid()),
    'scout', exists (select 1 from radar_scouts where user_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

-- Tuesdays, 4.17 am in Singapore.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
exception when others then raise notice 'pg_net is off: the weekly check will not reach the reader (%)', sqlerrm;
end $$;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('radar-weekly', '17 20 * * 1', 'select public.radar_start()');
    perform cron.schedule('radar-tidy', '49 19 * * *', 'select public.radar_tidy()');
  end if;
exception when others then raise notice 'pg_cron is off: run radar_start() by hand (%)', sqlerrm;
end $$;

notify pgrst, 'reload schema';

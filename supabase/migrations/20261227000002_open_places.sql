-- Open place data for the planner (ADR-060): Singapore venues from the Overture Maps places theme
-- (CDLA-Permissive-2.0; records from Foursquare are Apache-2.0). Loaded and refreshed by
-- scripts/import-open-places.py, keyed on Overture's stable id, so a rerun never duplicates.
-- Kept apart from `places`, which stays the hand-checked catalogue. No phone numbers or emails.
create table if not exists public.open_places (
  id text primary key check (char_length(id) between 8 and 64),
  name text not null check (char_length(name) between 1 and 160),
  category text not null check (category in
    ('cinema', 'restaurant', 'cafe', 'food_court', 'museum', 'park', 'library', 'shopping', 'activity')),
  -- The dataset's own type labels, most specific last ("restaurant", "korean_restaurant").
  kinds text[] not null default '{}',
  -- Lower-case name and kinds, for word search.
  search text not null,
  address text,
  postal_code text check (postal_code is null or postal_code ~ '^\d{6}$'),
  lat double precision not null check (lat between 1.15 and 1.48),
  lng double precision not null check (lng between 103.6 and 104.1),
  website text check (website is null or website ~ '^https?://'),
  -- The dataset's own estimate that the place exists and is open (0 to 1).
  confidence real not null check (confidence between 0 and 1),
  dataset text not null,
  checked_on date,
  release text not null
);
create index if not exists open_places_lat_lng_idx on public.open_places (lat, lng);
create index if not exists open_places_postal_idx on public.open_places (postal_code);
alter table public.open_places enable row level security;
-- No policies: only the planner's server functions read it, through search_open_places().
revoke all on public.open_places from anon, authenticated;
grant all on public.open_places to service_role;

create or replace function public.search_open_places(
  p_lat double precision, p_lng double precision, p_radius_m int,
  p_categories text[] default null, p_kinds text[] default null, p_words text[] default null,
  p_postals text[] default null, p_street text default null, p_pattern text default null,
  p_limit int default 80
)
returns setof public.open_places language sql stable set search_path = public as $$
  with box as (select p_radius_m / 111000.0 as d)
  select o.* from open_places o, box
   where o.lat between p_lat - d and p_lat + d and o.lng between p_lng - d and p_lng + d
     and (p_categories is null or o.category = any(p_categories))
     and (
       (p_kinds is null and p_words is null and p_pattern is null)
       or o.kinds && coalesce(p_kinds, '{}')
       or (cardinality(p_words) > 0 and not exists (
            select 1 from unnest(p_words) w where position(w in o.search) = 0))
       -- Fixed patterns from the planner's own table of activities, never a person's text.
       or (p_pattern is not null and o.search ~ p_pattern)
     )
     and (p_street is null or position(p_street in lower(coalesce(o.address, ''))) > 0)
   order by coalesce(o.postal_code = any(p_postals), false) desc, o.confidence >= 0.85 desc,
            power(o.lat - p_lat, 2) + power(o.lng - p_lng, 2), o.id
   limit least(greatest(p_limit, 1), 200);
$$;
revoke execute on function public.search_open_places(double precision, double precision, int, text[], text[], text[], text[], text, text, int)
  from public, anon, authenticated;
grant execute on function public.search_open_places(double precision, double precision, int, text[], text[], text[], text[], text, text, int)
  to service_role;

-- A saved stop may come from this source.
alter table public.plan_stops drop constraint if exists plan_stops_provider_check;
alter table public.plan_stops add constraint plan_stops_provider_check
  check (provider is null or provider in ('catalogue', 'google_places', 'mall_directory', 'osm', 'onemap', 'user', 'overture'));

-- Fill places.nearest_mrt and walk_minutes from the pin, so every place shows how to get there.
-- The curated import and "Add a place" (add_place) only set coordinates, so 100+ places had no
-- station. A station further than MAX_WALK_METRES (a 20-minute walk) is not shown: for islands
-- and remote parks the "nearest" station would be misleading. Walk time follows the app's rule
-- (packages/shared/src/geo.ts): straight-line metres / 80 per minute, rounded up, at least 1.

create or replace function public.place_nearest_station(p_lat double precision, p_lng double precision)
returns table (code text, walk_minutes int)
language sql
stable
security definer
set search_path = public
as $$
  with d as (
    select m.code,
      2 * 6371000 * asin(least(1, sqrt(
        power(sin(radians(m.lat - p_lat) / 2), 2) +
        cos(radians(p_lat)) * cos(radians(m.lat)) * power(sin(radians(m.lng - p_lng) / 2), 2)
      ))) as metres
    from mrt_stations m
    where p_lat is not null and p_lng is not null
  )
  select d.code, greatest(1, ceil(d.metres / 80))::int
  from d
  where d.metres <= 1600
  order by d.metres
  limit 1
$$;
revoke all on function public.place_nearest_station(double precision, double precision) from public, anon, authenticated;

create or replace function public.places_fill_nearest_mrt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  s record;
begin
  -- Only fill what nobody set by hand; recompute when the pin moves.
  if tg_op = 'UPDATE' and (new.lat is distinct from old.lat or new.lng is distinct from old.lng)
     and new.nearest_mrt is not distinct from old.nearest_mrt then
    new.nearest_mrt := null;
    new.walk_minutes := null;
  end if;
  if new.nearest_mrt is null and new.lat is not null and new.lng is not null then
    select * into s from public.place_nearest_station(new.lat, new.lng);
    if found then
      new.nearest_mrt := s.code;
      new.walk_minutes := s.walk_minutes;
    end if;
  end if;
  return new;
end
$$;
revoke all on function public.places_fill_nearest_mrt() from public, anon, authenticated;

drop trigger if exists places_fill_nearest_mrt on public.places;
create trigger places_fill_nearest_mrt
  before insert or update of lat, lng, nearest_mrt on public.places
  for each row execute function public.places_fill_nearest_mrt();

-- Backfill places that have a pin but no station (the trigger fills it in).
update public.places set nearest_mrt = null
where nearest_mrt is null and lat is not null and lng is not null;

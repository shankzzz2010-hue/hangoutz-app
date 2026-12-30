-- Which part of Singapore: the 24 HDB towns and 3 estates (ADR-098, TOWNS in
-- packages/shared/src/aiplanner/areas.ts). The earlier names stay allowed, so what anybody already
-- saved is kept exactly as it is until they pick again. No row is changed.
create or replace function public.town_ok(p text)
returns boolean language sql immutable set search_path = public as $$
  select p in (
    'Ang Mo Kio', 'Bedok', 'Bishan', 'Bukit Batok', 'Bukit Merah', 'Bukit Panjang',
    'Bukit Timah', 'Central Area', 'Changi', 'Choa Chu Kang', 'Clementi', 'Downtown Core',
    'Geylang', 'Hougang', 'Jurong East', 'Jurong West', 'Kallang', 'Kallang/Whampoa',
    'Marine Parade', 'Newton', 'Novena', 'Orchard', 'Outram', 'Pasir Ris',
    'Punggol', 'Queenstown', 'River Valley', 'Rochor', 'Sembawang', 'Sengkang',
    'Serangoon', 'Tampines', 'Tanglin', 'Tengah', 'Toa Payoh', 'Woodlands',
    'Yishun')
$$;
revoke all on function public.town_ok(text) from public;
grant execute on function public.town_ok(text) to anon, authenticated, service_role;

alter table public.profile_private drop constraint if exists profile_private_area_ok;
alter table public.profile_private add constraint profile_private_area_ok
  check (home_area is null or town_ok(home_area));

-- "Kallang/Whampoa" and "Central Area" are towns and not planning areas, so the list replaces the
-- link to the planning_areas table.
alter table public.meeting_areas drop constraint if exists meeting_areas_area_fkey;
alter table public.meeting_areas drop constraint if exists meeting_areas_town_ok;
alter table public.meeting_areas add constraint meeting_areas_town_ok check (town_ok(area));

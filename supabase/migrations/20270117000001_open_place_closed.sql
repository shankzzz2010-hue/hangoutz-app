-- Places that have closed, or may have (ADR-096). 'closed' is hidden everywhere but its own page;
-- 'maybe' comes last, is never dealt or planned unasked, and says why on its page. Nothing is deleted.
alter table public.open_places add column if not exists closed text
  check (closed in ('maybe', 'closed'));
alter table public.open_places add column if not exists closed_why text
  check (closed_why in ('own_list', 'own_site', 'building', 'reports', 'checked'));
-- A mall with a closing date shuts by itself on the day.
alter table public.open_places add column if not exists closes_on date;
-- Its pin is where OneMap puts its address (ADR-097). A new release starts unproven.
alter table public.open_places add column if not exists spot_ok boolean not null default false;
update public.open_places set spot_ok = true where release = '2026-12-16.0';
grant select (closed, closed_why, closes_on, spot_ok) on public.open_places to anon, authenticated;

-- "It moved" is not "closed": the report says which.
alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check
  check (reason in ('closed', 'moved', 'wrong_info', 'inappropriate', 'other'));

-- Two different people saying the same thing is enough to say "may have closed", never to hide it.
-- An admin settling the reports takes that back.
create or replace function public._closed_reports() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.reason not in ('closed', 'moved') then return new; end if;
  select count(distinct reporter_id) into n from reports
    where place_id = new.place_id and reason in ('closed', 'moved') and not resolved and created_at > now() - interval '180 days';
  if n >= 2 then
    update open_places set closed = 'maybe', closed_why = 'reports' where id = new.place_id::text and closed is null;
  elsif n = 0 then
    update open_places set closed = null, closed_why = null where id = new.place_id::text and closed = 'maybe' and closed_why = 'reports';
  end if;
  return new;
end $$;
revoke execute on function public._closed_reports() from public, anon, authenticated;
grant execute on function public._closed_reports() to service_role;
drop trigger if exists zz_closed_reports on public.reports;
create trigger zz_closed_reports after insert or update of resolved on public.reports
  for each row execute function public._closed_reports();

-- A place an admin closes must not come back from the open data under the same id.
create or replace function public._closed_place() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'closed' then
    update open_places set closed = 'closed', closed_why = 'checked' where id = new.id::text;
  elsif old.status = 'closed' then
    update open_places set closed = null, closed_why = null where id = new.id::text and closed_why = 'checked';
  end if;
  return new;
end $$;
revoke execute on function public._closed_place() from public, anon, authenticated;
grant execute on function public._closed_place() to service_role;
drop trigger if exists zz_closed_place on public.places;
create trigger zz_closed_place after update of status on public.places
  for each row when (new.status is distinct from old.status) execute function public._closed_place();

-- The planner's search: the same as before, without closed ones, and doubtful ones only by name.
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
     and (o.closes_on is null or o.closes_on > (now() at time zone 'Asia/Singapore')::date)
     and (o.closed is null or (o.closed = 'maybe' and cardinality(p_words) > 0))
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
   order by o.closed is null desc, coalesce(o.postal_code = any(p_postals), false) desc, o.confidence >= 0.85 desc,
            power(o.lat - p_lat, 2) + power(o.lng - p_lng, 2), o.id
   limit least(greatest(p_limit, 1), 200);
$$;
revoke execute on function public.search_open_places(double precision, double precision, int, text[], text[], text[], text[], text, text, int)
  from public, anon, authenticated;
grant execute on function public.search_open_places(double precision, double precision, int, text[], text[], text[], text[], text, text, int)
  to service_role;

-- How many browsers opened Hangoutz, looked round as a guest and made a plan as one (ADR-090).
--
-- Totals only. A browser remembers the day it last said "I'm here", and says so at most once a day;
-- what arrives is "one more today" and whether it is its first time ever. No address, no id, no page.
-- Reported by the browser, so a careful estimate and never proof.

create table public.visit_days (
  day date not null,
  what text not null check (what in ('open', 'guest', 'guest_plan')),
  browsers int not null default 0 check (browsers >= 0),
  first_time int not null default 0 check (first_time between 0 and browsers),
  primary key (day, what)
);
alter table public.visit_days enable row level security;
-- No policies: written by count_visit() and read by app_stats() only.
revoke all on public.visit_days from public, anon, authenticated;
grant all on public.visit_days to service_role;

create or replace function public.count_visit(p_what text, p_first boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_what is null or p_what not in ('open', 'guest', 'guest_plan') then
    raise exception 'unknown count' using errcode = '22023';
  end if;
  insert into visit_days as v (day, what, browsers, first_time)
  values ((now() at time zone 'Asia/Singapore')::date, p_what, 1, coalesce(p_first, false)::int)
  on conflict (day, what) do update
    set browsers = v.browsers + 1, first_time = v.first_time + excluded.first_time;
end $$;
revoke execute on function public.count_visit(text, boolean) from public;
grant execute on function public.count_visit(text, boolean) to anon, authenticated, service_role;

-- The dashboard's numbers as they were, now with the visits. The first one checks the key.
alter function public.app_stats(text) rename to app_stats_base;
revoke execute on function public.app_stats_base(text) from public, anon, authenticated;

create function public.app_stats(p_key text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  base jsonb := app_stats_base(p_key);
  today date := (now() at time zone 'Asia/Singapore')::date;
begin
  return base || jsonb_build_object('visits', (
    select jsonb_build_object('since', (select min(day) from visit_days)) || jsonb_object_agg(k, jsonb_build_object(
      'ever', (select coalesce(sum(first_time), 0) from visit_days where what = k),
      'new_7', (select coalesce(sum(first_time), 0) from visit_days where what = k and day > today - 7),
      'today', (select coalesce(sum(browsers), 0) from visit_days where what = k and day = today),
      'days', (select jsonb_agg(jsonb_build_object('day', d::date,
          'n', coalesce((select browsers from visit_days where what = k and day = d::date), 0)) order by d)
        from generate_series(today - 29, today, interval '1 day') d)))
    from unnest(array['open', 'guest', 'guest_plan']) k));
end $$;
revoke execute on function public.app_stats(text) from public;
grant execute on function public.app_stats(text) to anon, authenticated, service_role;

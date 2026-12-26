-- Product metrics without trackers (spec section 15; ADR-053).
--
-- Most of spec 15's measures already sit in the app's own tables (saves, registrations,
-- friend requests, plans, applications), so they are counted from there and nothing new is
-- collected for them. Two things cannot be counted that way, and are recorded as little as
-- possible:
--
--   activity_days        one row per signed-in person per Singapore day they opened the app:
--                        no time, no screen, no device. Gives weekly active and returning
--                        people. Deleted with the account; purged after 400 days.
--   listing_daily_counts per listing per day: how often its page was opened and its
--                        registration link was tapped. No person attached at all, signed in
--                        or not. Client-reported, so a rough count (not deduplicated).
--
-- Only admins read any of it, and only as weekly totals through admin_product_metrics().

-- 1. Active days -------------------------------------------------------------------------

create table public.activity_days (
  user_id uuid not null references public.profiles on delete cascade,
  day date not null,
  primary key (user_id, day)
);
create index activity_days_day_idx on public.activity_days (day);
alter table public.activity_days enable row level security;
-- No policies: the API reads and writes it only through the functions below.
revoke all on public.activity_days from anon, authenticated;
grant all on public.activity_days to service_role;

create or replace function public.note_active()
returns void language sql security definer set search_path = public as $$
  insert into activity_days (user_id, day)
  select auth.uid(), (now() at time zone 'Asia/Singapore')::date
  where auth.uid() is not null
    and exists (select 1 from profiles where id = auth.uid())
  on conflict do nothing;
$$;
revoke execute on function public.note_active() from public, anon;
grant execute on function public.note_active() to authenticated, service_role;

-- 2. Listing counts ----------------------------------------------------------------------

create table public.listing_daily_counts (
  opportunity_id uuid not null references public.opportunities on delete cascade,
  day date not null,
  views int not null default 0 check (views >= 0),
  link_clicks int not null default 0 check (link_clicks >= 0),
  primary key (opportunity_id, day)
);
alter table public.listing_daily_counts enable row level security;
revoke all on public.listing_daily_counts from anon, authenticated;
grant all on public.listing_daily_counts to service_role;

-- Counts only listings the caller can see (so hidden and friends-only listings stay unknown).
create or replace function public.count_listing(p_id uuid, p_what text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_what not in ('view', 'link') then
    raise exception 'unknown count' using errcode = '22023';
  end if;
  if not public.can_see_opportunity(p_id) then
    return;
  end if;
  insert into listing_daily_counts as c (opportunity_id, day, views, link_clicks)
  values (p_id, (now() at time zone 'Asia/Singapore')::date,
          (p_what = 'view')::int, (p_what = 'link')::int)
  on conflict (opportunity_id, day) do update
    set views = c.views + excluded.views,
        link_clicks = c.link_clicks + excluded.link_clicks;
end $$;
revoke execute on function public.count_listing(uuid, text) from public;
grant execute on function public.count_listing(uuid, text) to anon, authenticated, service_role;

-- 3. Purge -------------------------------------------------------------------------------

create or replace function public.purge_activity_days()
returns integer language sql security definer set search_path = public as $$
  with gone as (delete from activity_days where day < current_date - 400 returning 1)
  select count(*)::int from gone;
$$;
revoke execute on function public.purge_activity_days() from public, anon, authenticated;
grant execute on function public.purge_activity_days() to service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- 04:07 Singapore time, daily.
    perform cron.schedule('purge-activity-days', '7 20 * * *', 'select public.purge_activity_days()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end;
$$;

-- 4. Weekly metrics for admins -----------------------------------------------------------
--
-- Weeks are Singapore weeks starting Monday, newest first. "Planners" are people who made or
-- answered a plan that week (a signed-in plan_voters row); "repeat planners" also did so in an
-- earlier week, which is the measure of whether plans happen again. "Participation" is the
-- spec's opportunity-to-participation conversion: of people who touched a listing in the
-- tracker that week, the share whose listing ended the week registered, applied, accepted or
-- completed (the tracker keeps the current state only, so this is approximate).

create or replace function public.admin_product_metrics(p_weeks int default 12)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  first_week date := date_trunc('week', (now() at time zone 'Asia/Singapore'))::date
                     - 7 * (least(greatest(p_weeks, 1), 52) - 1);
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'weeks', (
      with weeks as (
        select generate_series(first_week,
                               date_trunc('week', (now() at time zone 'Asia/Singapore'))::date,
                               interval '7 days')::date as week
      ),
      wk as (select week, week + 7 as next_week from weeks),
      planning as (
        select distinct v.user_id,
               date_trunc('week', (v.created_at at time zone 'Asia/Singapore'))::date as week
        from plan_voters v where v.user_id is not null
        union
        select p.creator_id, date_trunc('week', (p.created_at at time zone 'Asia/Singapore'))::date
        from plans p
      )
      select coalesce(jsonb_agg(jsonb_build_object(
        'week', w.week,
        'active_people', (select count(distinct a.user_id) from activity_days a
                           where a.day >= w.week and a.day < w.next_week),
        'returning_people', (select count(distinct a.user_id) from activity_days a
                             where a.day >= w.week and a.day < w.next_week
                               and exists (select 1 from activity_days b
                                           where b.user_id = a.user_id and b.day < w.week)),
        'new_accounts', (select count(*) from profiles pr
                         where (pr.created_at at time zone 'Asia/Singapore')::date >= w.week
                           and (pr.created_at at time zone 'Asia/Singapore')::date < w.next_week),
        'listing_views', (select coalesce(sum(c.views), 0) from listing_daily_counts c
                          where c.day >= w.week and c.day < w.next_week),
        'registration_link_taps', (select coalesce(sum(c.link_clicks), 0) from listing_daily_counts c
                                   where c.day >= w.week and c.day < w.next_week),
        'listings_saved', (select count(*) from opportunity_participation op
                           where (op.created_at at time zone 'Asia/Singapore')::date >= w.week
                             and (op.created_at at time zone 'Asia/Singapore')::date < w.next_week),
        'registrations_confirmed', (select count(*) from opportunity_participation op
                                    where op.state in ('registered', 'accepted', 'completed')
                                      and (op.updated_at at time zone 'Asia/Singapore')::date >= w.week
                                      and (op.updated_at at time zone 'Asia/Singapore')::date < w.next_week),
        'calendar_additions', (select count(*) from opportunity_participation op
                               where op.calendar_added
                                 and (op.updated_at at time zone 'Asia/Singapore')::date >= w.week
                                 and (op.updated_at at time zone 'Asia/Singapore')::date < w.next_week),
        'participation_pct', (
          select round(100.0 * count(*) filter (where op.state in ('registered', 'applied', 'accepted', 'completed'))
                       / nullif(count(*), 0), 1)
          from (select distinct on (user_id) user_id, state from opportunity_participation
                where (updated_at at time zone 'Asia/Singapore')::date >= w.week
                  and (updated_at at time zone 'Asia/Singapore')::date < w.next_week
                order by user_id, (state in ('registered', 'applied', 'accepted', 'completed')) desc) op),
        'place_hearts', (select count(*) from hearts h
                         where (h.created_at at time zone 'Asia/Singapore')::date >= w.week
                           and (h.created_at at time zone 'Asia/Singapore')::date < w.next_week),
        'friend_requests', (select count(*) from friendships f
                            where f.status <> 'blocked'
                              and (f.created_at at time zone 'Asia/Singapore')::date >= w.week
                              and (f.created_at at time zone 'Asia/Singapore')::date < w.next_week),
        'plans_made', (select count(*) from plans p
                       where (p.created_at at time zone 'Asia/Singapore')::date >= w.week
                         and (p.created_at at time zone 'Asia/Singapore')::date < w.next_week),
        'planners', (select count(distinct pl.user_id) from planning pl where pl.week = w.week),
        'repeat_planners', (select count(distinct pl.user_id) from planning pl
                            where pl.week = w.week
                              and exists (select 1 from planning e
                                          where e.user_id = pl.user_id and e.week < w.week)),
        'project_applications', (select count(*) from project_applications pa
                                 where (pa.created_at at time zone 'Asia/Singapore')::date >= w.week
                                   and (pa.created_at at time zone 'Asia/Singapore')::date < w.next_week),
        'listings_submitted', (select count(*) from opportunities o
                               where o.title not like 'SAMPLE%'
                                 and (o.created_at at time zone 'Asia/Singapore')::date >= w.week
                                 and (o.created_at at time zone 'Asia/Singapore')::date < w.next_week)
      ) order by w.week desc), '[]')
      from wk w
    ),
    'freshness', jsonb_build_object(
      'published', (select count(*) from opportunities where status = 'published'
                      and title not like 'SAMPLE%'),
      'checked_in_90_days', (select count(*) from opportunities where status = 'published'
                               and title not like 'SAMPLE%'
                               and verified_at >= now() - interval '90 days')
    )
  );
end $$;
revoke execute on function public.admin_product_metrics(int) from public, anon;
grant execute on function public.admin_product_metrics(int) to authenticated, service_role;

-- 5. Your data export includes your active days -----------------------------------------

alter function public.export_my_data() rename to export_my_data_v8;
revoke execute on function public.export_my_data_v8() from public, anon, authenticated;
grant execute on function public.export_my_data_v8() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v8()
    || jsonb_build_object(
      'days_you_opened_the_app', (select coalesce(jsonb_agg(day order by day), '[]')
                                  from activity_days where user_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

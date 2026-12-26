-- Planner v3 (ADR-060). Additive only: new tables and functions, nothing dropped or rewritten.
--
--   provider_usage + provider_usage_hit()  atomic counter per provider and period (a day or a month),
--                                 in units, with a hard stop at the limit the edge function passes
--                                 (80% of each free allowance). Service role only.
--   planner_run_costs             outside calls, seconds and estimated cost per plan. Service role only.
--   planner_feedback              what a person kept, swapped or removed, by kind. Own rows only.
--   meeting_areas                 opt-in: one approximate planning area for meeting halfway.
--   planner_friend_interests()    how many visible friends share an interest; never fewer than two.
--   planner_friend_tastes()       places visible friends hearted, for "similar to a place Dan hearted".
--   planner_group_areas()         opted-in areas of a group's members, with no names attached.

create table if not exists public.provider_usage (
  provider text not null check (provider ~ '^[a-z_]{2,40}$'),
  period text not null check (period ~ '^\d{4}-\d{2}(-\d{2})?$'),
  units bigint not null default 0 check (units >= 0),
  primary key (provider, period)
);
alter table public.provider_usage enable row level security;
revoke all on public.provider_usage from anon, authenticated;
grant all on public.provider_usage to service_role;

-- Takes `p_units` and says whether the call may go ahead. Nothing is taken when it would pass the
-- limit, and two concurrent calls cannot both take the last units.
create or replace function public.provider_usage_hit(p_provider text, p_period text, p_units int, p_limit bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if p_limit is null or p_limit < 0 or p_units is null or p_units < 0 then
    raise exception 'units and limit required' using errcode = '22023';
  end if;
  insert into provider_usage (provider, period) values (p_provider, p_period)
  on conflict (provider, period) do nothing;
  update provider_usage set units = units + p_units
   where provider = p_provider and period = p_period and units + p_units <= p_limit
  returning units into v;
  return v is not null;
end $$;
revoke execute on function public.provider_usage_hit(text, text, int, bigint) from public, anon, authenticated;
grant execute on function public.provider_usage_hit(text, text, int, bigint) to service_role;

create table if not exists public.planner_run_costs (
  id uuid primary key default gen_random_uuid(),
  -- {"google_text_search": 4, "onemap_route": 3, ...}
  calls jsonb not null check (jsonb_typeof(calls) = 'object' and pg_column_size(calls) < 2000),
  estimated_cost_usd numeric(10, 6) not null default 0 check (estimated_cost_usd >= 0),
  duration_ms int check (duration_ms is null or duration_ms >= 0),
  created_at timestamptz not null default now()
);
create index if not exists planner_run_costs_created_idx on public.planner_run_costs (created_at);
alter table public.planner_run_costs enable row level security;
revoke all on public.planner_run_costs from anon, authenticated;
grant all on public.planner_run_costs to service_role;

create table if not exists public.planner_feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  action text not null check (action in ('kept', 'swapped', 'removed')),
  -- Kinds only ("korean", "park"), never a Google place's name or details.
  tags text[] not null check (cardinality(tags) between 1 and 6 and array_to_string(tags, ',') ~ '^[a-z0-9_, -]{2,200}$'),
  created_at timestamptz not null default now()
);
create index if not exists planner_feedback_user_idx on public.planner_feedback (user_id, created_at desc);
alter table public.planner_feedback enable row level security;
drop policy if exists planner_feedback_own_read on public.planner_feedback;
create policy planner_feedback_own_read on public.planner_feedback for select to authenticated using (user_id = auth.uid());
drop policy if exists planner_feedback_own_insert on public.planner_feedback;
create policy planner_feedback_own_insert on public.planner_feedback for insert to authenticated with check (user_id = auth.uid());
drop policy if exists planner_feedback_own_delete on public.planner_feedback;
create policy planner_feedback_own_delete on public.planner_feedback for delete to authenticated using (user_id = auth.uid());
revoke all on public.planner_feedback from anon, authenticated;
grant select, insert, delete on public.planner_feedback to authenticated;
grant all on public.planner_feedback to service_role;

create table if not exists public.meeting_areas (
  user_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  area text not null references public.planning_areas (name) on update cascade,
  updated_at timestamptz not null default now()
);
alter table public.meeting_areas enable row level security;
drop policy if exists meeting_areas_own on public.meeting_areas;
create policy meeting_areas_own on public.meeting_areas for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.meeting_areas from anon, authenticated;
grant select, insert, update, delete on public.meeting_areas to authenticated;
grant all on public.meeting_areas to service_role;

create or replace function public.planner_friend_interests(p_group uuid default null)
returns table (interest text, friends int, out_of int)
language sql stable security definer set search_path = public as $$
  with circle as (
    select p.id, p.interests from profiles p
     where auth.uid() is not null and p.id <> auth.uid()
       and public.are_friends(auth.uid(), p.id)
       and public.can_see_activity_of(p.id)
       and p.hearts_in_recommendations
       and (p_group is null or (
         exists (select 1 from group_members me where me.group_id = p_group and me.user_id = auth.uid())
         and exists (select 1 from group_members m where m.group_id = p_group and m.user_id = p.id)))
  )
  select i, count(*)::int, (select count(*) from circle)::int
    from circle, unnest(circle.interests) i
   group by i having count(*) >= 2
   order by 2 desc, 1 limit 30;
$$;
revoke execute on function public.planner_friend_interests(uuid) from public, anon;
grant execute on function public.planner_friend_interests(uuid) to authenticated;

create or replace function public.planner_friend_tastes(p_kinds text[])
returns table (friend_id uuid, friend_name text, place_name text, kind text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, pl.name, pl.kind
    from hearts h
    join profiles p on p.id = h.user_id
    join places pl on pl.id = h.place_id and pl.status = 'active'
   where auth.uid() is not null and p.id <> auth.uid()
     and public.are_friends(auth.uid(), p.id)
     and public.can_see_activity_of(p.id)
     and p.hearts_in_recommendations
     and pl.kind = any(p_kinds)
   order by h.created_at desc limit 20;
$$;
revoke execute on function public.planner_friend_tastes(text[]) from public, anon;
grant execute on function public.planner_friend_tastes(text[]) to authenticated;

-- Only when at least two people besides the caller opted in: one area could be traced to a person.
create or replace function public.planner_group_areas(p_group uuid)
returns table (area text, people int)
language sql stable security definer set search_path = public as $$
  with members as (
    select a.area, a.user_id from group_members m join meeting_areas a on a.user_id = m.user_id
     where m.group_id = p_group
       and exists (select 1 from group_members me where me.group_id = p_group and me.user_id = auth.uid())
       and (m.user_id = auth.uid() or public.are_friends(auth.uid(), m.user_id))
  )
  select area, count(*)::int from members
   where (select count(*) from members where user_id <> auth.uid()) >= 2
   group by area order by 1;
$$;
revoke execute on function public.planner_group_areas(uuid) from public, anon;
grant execute on function public.planner_group_areas(uuid) to authenticated;

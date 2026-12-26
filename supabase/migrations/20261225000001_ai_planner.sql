-- AI planner v1 (ADR-059). Additive only: new tables, new columns, new functions. No drops,
-- deletes or renames of existing objects.
--
--   mall_directory, mall_tenants  public facts (names, street address, postal code, coordinates,
--                                 category, floor, source, fetched_at). Seeded from OneMap by
--                                 supabase/seed/mall-directory.sql. Never other sites' text/photos.
--   api_usage + api_usage_hit()   the Google Places quota guard: atomic monthly counter per SKU,
--                                 hard stop at the limit the edge function passes (80% of free).
--   planner_cache                 24h cache: parse results by normalised-text hash, Overpass answers.
--                                 Service role only. Never Google content.
--   plan_generations (+columns)   reused as the planner's run log (no second log table); the view
--                                 planner_runs shows the AI planner's rows with tokens and cost.
--   record_ai_plan_run()          10 generations a day per user, 3 model edits per plan per day.
--   plan_stops (+columns)         provider, provider_place_id, stop_kind, provenance per fact.
--   external_hearts               hearts on Google places: only (provider, place id) is stored.
--   profiles.hearts_in_recommendations  hide your hearts from friends' recommendations.
--   planner_friend_hearts()       accepted friends' visible hearts on the given places; names only
--                                 for friends who allow it, otherwise counted, never named.

-- Mall directory ------------------------------------------------------------------------------------
create table if not exists public.mall_directory (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (char_length(name) between 2 and 80),
  aliases text[] not null default '{}',
  street_address text not null check (char_length(street_address) between 3 and 120),
  postal_code text not null check (postal_code ~ '^\d{6}$'),
  lat double precision not null check (lat between 1.15 and 1.48),
  lng double precision not null check (lng between 103.6 and 104.1),
  source text not null check (source in ('onemap', 'mall_site', 'admin')),
  source_url text check (source_url is null or source_url ~ '^https://'),
  fetched_at date not null,
  created_at timestamptz not null default now()
);
alter table public.mall_directory enable row level security;
drop policy if exists mall_directory_read on public.mall_directory;
create policy mall_directory_read on public.mall_directory for select to anon, authenticated using (true);
grant select on public.mall_directory to anon, authenticated;
grant all on public.mall_directory to service_role;

create table if not exists public.mall_tenants (
  id uuid primary key default gen_random_uuid(),
  mall_id text not null references public.mall_directory on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  category text not null check (category in ('cinema', 'restaurant', 'cafe', 'food_court', 'library', 'shop', 'activity', 'other')),
  -- Only from the mall directory's category or the venue's own page; never guessed.
  cuisine_tags text[] not null default '{}',
  floor text check (floor is null or char_length(floor) <= 10),
  source text not null check (source in ('onemap', 'mall_site', 'venue_site', 'admin')),
  source_url text check (source_url is null or source_url ~ '^https://'),
  fetched_at date not null,
  category_status text not null default 'estimated' check (category_status in ('verified', 'estimated', 'unverified')),
  created_at timestamptz not null default now(),
  unique (mall_id, name)
);
create index if not exists mall_tenants_category_idx on public.mall_tenants (category, mall_id);
alter table public.mall_tenants enable row level security;
drop policy if exists mall_tenants_read on public.mall_tenants;
create policy mall_tenants_read on public.mall_tenants for select to anon, authenticated using (true);
grant select on public.mall_tenants to anon, authenticated;
grant all on public.mall_tenants to service_role;

-- Google quota guard ----------------------------------------------------------------------------------
create table if not exists public.api_usage (
  provider text not null check (provider in ('google_places', 'google_routes', 'gemini')),
  sku text not null check (sku ~ '^[a-z_]{3,60}$'),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  count int not null default 0 check (count >= 0),
  primary key (provider, sku, month)
);
alter table public.api_usage enable row level security;
-- No policies: the API roles cannot read or write it. The edge function uses api_usage_hit().
revoke all on public.api_usage from anon, authenticated;
grant all on public.api_usage to service_role;

-- Counts one call and says whether it may go ahead. Atomic: two concurrent calls cannot both take
-- the last free unit. Returns false (and counts nothing) once `p_limit` is reached.
create or replace function public.api_usage_hit(p_provider text, p_sku text, p_month text, p_limit int)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  if p_limit is null or p_limit < 0 then
    raise exception 'limit required' using errcode = '22023';
  end if;
  insert into api_usage (provider, sku, month, count) values (p_provider, p_sku, p_month, 0)
  on conflict (provider, sku, month) do nothing;
  update api_usage set count = count + 1
   where provider = p_provider and sku = p_sku and month = p_month and count < p_limit
  returning count into v_count;
  return v_count is not null;
end $$;
revoke execute on function public.api_usage_hit(text, text, text, int) from public, anon, authenticated;
grant execute on function public.api_usage_hit(text, text, text, int) to service_role;

-- Short-lived planner cache (service role only) ------------------------------------------------------
create table if not exists public.planner_cache (
  key text primary key check (char_length(key) between 3 and 300),
  value jsonb not null,
  expires_at timestamptz not null
);
create index if not exists planner_cache_expiry_idx on public.planner_cache (expires_at);
alter table public.planner_cache enable row level security;
revoke all on public.planner_cache from anon, authenticated;
grant all on public.planner_cache to service_role;

-- Run log: reuse plan_generations ---------------------------------------------------------------------
alter table public.plan_generations add column if not exists planner text not null default 'wizard'
  check (planner in ('wizard', 'ai_v1'));
alter table public.plan_generations add column if not exists google_calls int
  check (google_calls is null or google_calls between 0 and 20);
alter table public.plan_generations add column if not exists estimated_cost_usd numeric(10, 6)
  check (estimated_cost_usd is null or estimated_cost_usd >= 0);
alter table public.plan_generations add column if not exists verdict text
  check (verdict is null or verdict in ('pass', 'pass_with_warnings', 'partial', 'fail', 'question'));

create or replace view public.planner_runs with (security_invoker = true) as
  select id, user_id, plan_id, kind, provider, model, tokens_in, tokens_out, google_calls,
         estimated_cost_usd, verdict, created_at
    from public.plan_generations where planner = 'ai_v1';
grant select on public.planner_runs to authenticated, service_role;

-- 10 generations a day per user (shared with the wizard); 3 model edits per plan per day.
create or replace function public.record_ai_plan_run(
  p_kind text, p_hash text, p_provider text, p_plan uuid default null, p_model text default null,
  p_tokens_in int default null, p_tokens_out int default null, p_google_calls int default null,
  p_cost numeric default null, p_verdict text default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_kind not in ('full', 'partial') then
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  if p_kind = 'full' and (select count(*) from plan_generations
      where user_id = v_me and kind = 'full' and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'You have made 10 plans today. Try again tomorrow, or edit one you have.'
      using errcode = 'P0001', hint = 'daily_limit';
  end if;
  if p_kind = 'partial' then
    if p_plan is not null and not public.is_plan_participant(p_plan) then
      raise exception 'not your plan' using errcode = '42501';
    end if;
    if (select count(*) from plan_generations
         where user_id = v_me and kind = 'partial' and planner = 'ai_v1' and provider = 'ai'
           and coalesce(plan_id::text, request_hash) = coalesce(p_plan::text, p_hash)
           and created_at > now() - interval '24 hours') >= 3 and p_provider = 'ai' then
      raise exception 'This plan has used its 3 smart edits today. Swaps and moves still work.'
        using errcode = 'P0001', hint = 'plan_limit';
    end if;
  end if;
  insert into plan_generations (user_id, plan_id, kind, request_hash, provider, model, tokens_in,
                                tokens_out, planner, google_calls, estimated_cost_usd, verdict)
  values (v_me, p_plan, p_kind, p_hash, p_provider, left(p_model, 80), p_tokens_in, p_tokens_out,
          'ai_v1', p_google_calls, p_cost, p_verdict)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.record_ai_plan_run(text, text, text, uuid, text, int, int, int, numeric, text)
  from public, anon;
grant execute on function public.record_ai_plan_run(text, text, text, uuid, text, int, int, int, numeric, text)
  to authenticated, service_role;

-- Provenance on saved stops ---------------------------------------------------------------------------
alter table public.plan_stops add column if not exists provider text
  check (provider is null or provider in ('catalogue', 'google_places', 'mall_directory', 'osm', 'onemap', 'user'));
alter table public.plan_stops add column if not exists provider_place_id text
  check (provider_place_id is null or char_length(provider_place_id) between 1 and 300);
alter table public.plan_stops add column if not exists stop_kind text
  check (stop_kind is null or stop_kind in ('meal', 'movie', 'activity', 'rest', 'fixed'));
-- Per fact: {"venue": {"source","source_url","fetched_at","status"}, "time": {...}, "cost": {...}}.
alter table public.plan_stops add column if not exists provenance jsonb
  check (provenance is null or (jsonb_typeof(provenance) = 'object' and pg_column_size(provenance) < 4000));

-- Sets the planner's source fields on a plan's stops, by position, after save_plan_itinerary.
-- For Google places only the id is kept; the app fetches name and details live.
create or replace function public.set_plan_stop_sources(p_plan uuid, p_items jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_item jsonb;
  v_pos int := 0;
  v_n int := 0;
begin
  if not public.can_edit_plan(p_plan) then
    raise exception 'you cannot edit this plan' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 12 then
    raise exception 'a plan has 1 to 12 stops' using errcode = '22023';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    update plan_stops set
      provider = v_item->>'provider',
      provider_place_id = v_item->>'provider_place_id',
      stop_kind = v_item->>'stop_kind',
      provenance = v_item->'provenance'
    where id = (select id from plan_stops where plan_id = p_plan order by position offset v_pos limit 1);
    if found then v_n := v_n + 1; end if;
    v_pos := v_pos + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.set_plan_stop_sources(uuid, jsonb) from public, anon;
grant execute on function public.set_plan_stop_sources(uuid, jsonb) to authenticated;

-- Hearts on Google places: only the provider and place id ---------------------------------------------
create table if not exists public.external_hearts (
  user_id uuid not null references public.profiles on delete cascade,
  provider text not null check (provider in ('google_places')),
  provider_place_id text not null check (provider_place_id ~ '^[A-Za-z0-9_-]+$' and char_length(provider_place_id) between 10 and 300),
  created_at timestamptz not null default now(),
  primary key (user_id, provider, provider_place_id)
);
alter table public.external_hearts enable row level security;
drop policy if exists external_hearts_select on public.external_hearts;
create policy external_hearts_select on public.external_hearts for select to authenticated
  using (user_id = auth.uid() or public.can_see_activity_of(user_id));
drop policy if exists external_hearts_insert on public.external_hearts;
create policy external_hearts_insert on public.external_hearts for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists external_hearts_delete on public.external_hearts;
create policy external_hearts_delete on public.external_hearts for delete to authenticated
  using (user_id = auth.uid());
grant select, insert, delete on public.external_hearts to authenticated;
grant all on public.external_hearts to service_role;

-- Hide your hearts from friends' recommendations (they still see them on your profile if allowed).
alter table public.profiles add column if not exists hearts_in_recommendations boolean not null default true;
grant update (hearts_in_recommendations) on public.profiles to authenticated;

-- Friends' hearts on the given places, for "because Z hearted X". Accepted friends only, and only
-- hearts the caller may already see (can_see_activity_of). A friend who hid their hearts from
-- recommendations is returned without a name or id, so the app can only count them.
create or replace function public.planner_friend_hearts(p_place_ids uuid[], p_google_ids text[], p_group uuid default null)
returns table (friend_id uuid, friend_name text, place_key text, in_group boolean)
language sql stable security definer set search_path = public as $$
  with friends as (
    select p.id, p.display_name, p.hearts_in_recommendations as named
      from profiles p
     where auth.uid() is not null and p.id <> auth.uid()
       and public.are_friends(auth.uid(), p.id)
       and public.can_see_activity_of(p.id)
  ), members as (
    select m.user_id from group_members m
     where p_group is not null and m.group_id = p_group
       and exists (select 1 from group_members me where me.group_id = p_group and me.user_id = auth.uid())
  )
  select case when f.named then f.id end, case when f.named then f.display_name end,
         'catalogue:' || h.place_id::text, f.id in (select user_id from members)
    from hearts h join friends f on f.id = h.user_id
   where h.place_id = any(coalesce(p_place_ids, '{}'))
  union all
  select case when f.named then f.id end, case when f.named then f.display_name end,
         'google_places:' || e.provider_place_id, f.id in (select user_id from members)
    from external_hearts e join friends f on f.id = e.user_id
   where e.provider_place_id = any(coalesce(p_google_ids, '{}'))
   limit 200;
$$;
revoke execute on function public.planner_friend_hearts(uuid[], text[], uuid) from public, anon;
grant execute on function public.planner_friend_hearts(uuid[], text[], uuid) to authenticated;

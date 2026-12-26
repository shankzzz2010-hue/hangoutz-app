-- Master overhaul, functions (ADR-054). Additive: new functions only.
--
--   place_topic(kind)            mirrors placeTopic() in packages/shared/src/explore.ts
--   explore_feed(...)            filtered, ordered, paged Explore feed (server side)
--   plan_candidates(...)         planner retrieval with the hard constraints applied
--   plan_generation_allowance()  daily and per-plan limits for the planner
--   record_plan_generation(...)  logs a generation (cache + token log)
--   cached_plan_generation(...)  an identical request from the last 24 hours, if any
--   save_plan_itinerary(...)     replaces a plan's items if nobody else saved in between
--   friends_plans()              plans friends shared with friends (accepted friends only)
--   set_plan_role(...)           creator gives a participant a role

create or replace function public.place_topic(p_kind text)
returns text language sql immutable set search_path = public as $$
  select case
    when p_kind in ('library', 'study') then 'education'
    when p_kind = 'community_space' then 'community'
    when p_kind = 'cinema' then 'music_performance'
    when p_kind in ('hawker', 'cafe', 'restaurant', 'dessert', 'bar') then 'food'
    when p_kind in ('reserve', 'coast', 'garden', 'allotment', 'therapeutic', 'playground', 'park')
      then 'outdoors'
    when p_kind in ('museum', 'historic', 'worship', 'landmark') then 'arts_culture'
    when p_kind in ('pool', 'climbing', 'court', 'stadium', 'fitness', 'golf', 'water_sports')
      then 'sports_fitness'
    when p_kind in ('attraction', 'escape_room', 'arcade', 'vr', 'kids_play', 'casino', 'workshop')
      then 'games_hobbies'
    else null
  end;
$$;
grant execute on function public.place_topic(text) to anon, authenticated;

-- Explore ----------------------------------------------------------------------------------------
-- SECURITY INVOKER: row level security decides which places, listings and hearts the caller
-- may see, exactly as for the rest of the app.
create or replace function public.explore_feed(
  p_type text default 'all',
  p_topics text[] default '{}',
  p_weather text default null,
  p_budget text default null,
  p_query text default '',
  p_friends boolean default false,
  p_for_you boolean default false,
  p_offset int default 0,
  p_limit int default 24
)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  v_today date := (now() at time zone 'Asia/Singapore')::date;
  v_me uuid := auth.uid();
  v_words text[] := array_remove(regexp_split_to_array(lower(btrim(coalesce(p_query, ''))), '\s+'), '');
  v_budget text[] := case p_budget
    when 'free' then array['free']
    when 'under_10' then array['free', 'under_10']
    when 'under_25' then array['free', 'under_10', 'under_25']
    else null end;
  v_topics text[] := coalesce(p_topics, '{}');
  v_friend_events uuid[] := '{}';
  v_for_you text[] := '{}';
  v_result jsonb;
begin
  if p_type not in ('all', 'place', 'event') then
    raise exception 'unknown type' using errcode = '22023';
  end if;
  if p_weather is not null and p_weather not in ('indoor', 'sheltered', 'outdoor') then
    raise exception 'unknown weather' using errcode = '22023';
  end if;
  if p_budget is not null and v_budget is null then
    raise exception 'unknown budget' using errcode = '22023';
  end if;
  p_limit := least(greatest(coalesce(p_limit, 24), 1), 60);
  p_offset := greatest(coalesce(p_offset, 0), 0);

  if p_friends and v_me is not null then
    select coalesce(array_agg(distinct fi.opportunity_id), '{}') into v_friend_events
      from public.friends_interested(
        array(select o.id from opportunities o where o.status = 'published')) fi;
  end if;
  if p_for_you and v_me is not null then
    select coalesce(array_agg(distinct t), '{}') into v_for_you from (
      select public.place_topic(p.kind) t from hearts h join places p on p.id = h.place_id
        where h.user_id = v_me
      union
      select o.category from opportunity_participation op
        join opportunities o on o.id = op.opportunity_id where op.user_id = v_me
    ) x where t is not null;
  end if;

  with entries as (
    select 'place'::text as kind, p.id, p.name as title,
           lower(p.name || ' ' || p.area || ' ' || coalesce(p.address, '')) as haystack,
           public.place_topic(p.kind) as topic, p.weather, p.cost_band,
           null::date as starts_on, null::date as ends_on, p.photo_path is not null as has_photo,
           (p_friends and exists (select 1 from hearts h where h.place_id = p.id and h.user_id <> v_me))
             as by_friend
      from places p
      where p.status = 'active' and p.name not like 'SAMPLE%'
    union all
    select 'event', o.id, o.title,
           lower(o.title || ' ' || coalesce(o.location_name, '') || ' ' || coalesce(o.area, '') || ' '
                 || coalesce(o.organiser_name, '')),
           case when o.category in ('music_performance', 'food', 'sports_fitness', 'games_hobbies',
                  'arts_culture', 'community', 'outdoors', 'environment', 'education', 'social_impact')
                then o.category end,
           o.weather, o.cost_band, o.starts_on, o.ends_on, o.image_path is not null,
           o.id = any (v_friend_events)
      from opportunities o
      where o.status = 'published' and o.type <> 'project' and o.title not like 'SAMPLE%'
        and (o.starts_on is null or coalesce(o.ends_on, o.starts_on) >= v_today)
  ),
  base as (
    -- every filter except topics (the tile counts ignore topics)
    select e.* from entries e
    where (p_type = 'all' or e.kind = p_type)
      and (p_weather is null or e.weather = p_weather)
      and (v_budget is null or e.cost_band = any (v_budget))
      and (cardinality(v_words) = 0 or (select bool_and(strpos(e.haystack, w) > 0) from unnest(v_words) w))
      and (not p_friends or e.by_friend)
      and (not p_for_you or e.topic = any (v_for_you))
  ),
  matched as (
    select * from base where cardinality(v_topics) = 0 or topic = any (v_topics)
  ),
  dated as (
    select m.*, row_number() over (order by greatest(m.starts_on, v_today), m.title, m.id) as r
      from matched m where m.kind = 'event' and m.starts_on is not null
  ),
  plcs as (
    select m.*, row_number() over (order by m.has_photo desc, m.title, m.id) as r
      from matched m where m.kind = 'place'
  ),
  n as (select count(*) as n_e from dated),
  ordered as (
    select kind, id, 'main' as section, 0 as grp, 2 * r - 1 as pos from dated
    union all
    select kind, id, 'main', 0, case when r <= n.n_e then 2 * r else n.n_e + r end
      from plcs, n
    union all
    select kind, id, 'tbc', 1, row_number() over (order by title, id)
      from matched where kind = 'event' and starts_on is null
  )
  select jsonb_build_object(
    'total', (select count(*) from ordered),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('kind', kind, 'id', id, 'section', section)
                       order by grp, pos)
        from (select * from ordered order by grp, pos offset p_offset limit p_limit) pg), '[]'),
    'counts', coalesce((
      select jsonb_object_agg(topic, c) from (
        select topic, count(*) c from base where topic is not null group by topic) t), '{}'),
    'today', v_today
  ) into v_result;
  return v_result;
end $$;
grant execute on function public.explore_feed(text, text[], text, text, text, boolean, boolean, int, int)
  to anon, authenticated;

-- Planner: retrieval ----------------------------------------------------------------------------
-- Hard constraints only (distance, weather, budget, the date for events, adults-only places);
-- ranking happens in rankCandidates() (packages/shared/src/planner.ts), the same for the
-- deterministic planner and the model. Returns at most 120 rows, nearest first.
create or replace function public.plan_candidates(
  p_lat double precision,
  p_lng double precision,
  p_max_km double precision default null,
  p_date date default null,
  p_weather text[] default null,
  p_cost_bands text[] default null
)
returns table (
  kind text, id uuid, name text, topic text, place_kind text, area text, address text,
  lat double precision, lng double precision, nearest_mrt text, walk_minutes int,
  cost_band text, price_band int, weather text, opening_hours jsonb, photo_path text,
  url text, starts_on date, ends_on date, distance_km double precision,
  hearted_by_me boolean, friend_hearts int
)
language sql stable set search_path = public as $$
  with c as (
    select 'place'::text as kind, p.id, p.name, public.place_topic(p.kind) as topic, p.kind as place_kind,
           p.area, p.address, p.lat, p.lng, p.nearest_mrt, p.walk_minutes, p.cost_band, p.price_band,
           p.weather, p.opening_hours, p.photo_path, p.website as url, null::date as starts_on,
           null::date as ends_on
      from places p
      where p.status = 'active' and not p.adults_only and p.name not like 'SAMPLE%'
    union all
    select 'event', o.id, o.title,
           case when o.category in ('music_performance', 'food', 'sports_fitness', 'games_hobbies',
                  'arts_culture', 'community', 'outdoors', 'environment', 'education', 'social_impact')
                then o.category end,
           null, o.area, o.address, o.lat, o.lng, o.nearest_mrt, null, o.cost_band, null, o.weather,
           null, o.image_path, coalesce(o.external_information_url, o.external_registration_url),
           o.starts_on, o.ends_on
      from opportunities o
      where o.status = 'published' and o.type <> 'project' and o.title not like 'SAMPLE%'
        and o.lat is not null and p_date is not null and o.starts_on is not null
        and p_date between o.starts_on and coalesce(o.ends_on, o.starts_on)
        and coalesce(o.minimum_age, 0) <= 13
  ), d as (
    select c.*, 6371 * 2 * asin(sqrt(
        power(sin(radians(c.lat - p_lat) / 2), 2)
        + cos(radians(p_lat)) * cos(radians(c.lat)) * power(sin(radians(c.lng - p_lng) / 2), 2)))
        as distance_km
      from c
  )
  select d.kind, d.id, d.name, d.topic, d.place_kind, d.area, d.address, d.lat, d.lng, d.nearest_mrt,
         d.walk_minutes, d.cost_band, d.price_band, d.weather, d.opening_hours, d.photo_path, d.url,
         d.starts_on, d.ends_on, d.distance_km,
         d.kind = 'place' and exists (select 1 from hearts h where h.place_id = d.id and h.user_id = auth.uid()),
         case when d.kind = 'place' then (select count(*)::int from hearts h
           where h.place_id = d.id and h.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'))
           else 0 end
    from d
    where (p_max_km is null or d.distance_km <= p_max_km)
      and (p_weather is null or d.weather = any (p_weather))
      and (p_cost_bands is null or d.cost_band = any (p_cost_bands))
    order by d.distance_km
    limit 120;
$$;
grant execute on function public.plan_candidates(double precision, double precision, double precision, date, text[], text[])
  to authenticated;

-- Planner: limits, cache and log ----------------------------------------------------------------
create or replace function public.plan_generation_allowance(p_plan uuid default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'today_used', (select count(*) from plan_generations
                    where user_id = auth.uid() and kind = 'full'
                      and created_at > now() - interval '24 hours'),
    'today_limit', 10,
    'plan_used', case when p_plan is null then 0 else (
                    select count(*) from plan_generations
                    where user_id = auth.uid() and plan_id = p_plan and kind = 'partial') end,
    'plan_limit', 3)
  where auth.uid() is not null;
$$;
revoke execute on function public.plan_generation_allowance(uuid) from public, anon;
grant execute on function public.plan_generation_allowance(uuid) to authenticated;

create or replace function public.cached_plan_generation(p_hash text)
returns jsonb language sql stable security definer set search_path = public as $$
  select result from plan_generations
   where user_id = auth.uid() and request_hash = p_hash and kind = 'full'
     and created_at > now() - interval '24 hours' and result is not null
   order by created_at desc limit 1;
$$;
revoke execute on function public.cached_plan_generation(text) from public, anon;
grant execute on function public.cached_plan_generation(text) to authenticated;

-- Enforces the limits: 10 full plans a day, 3 partial regenerations per plan.
create or replace function public.record_plan_generation(
  p_kind text, p_hash text, p_provider text, p_plan uuid default null, p_model text default null,
  p_tokens_in int default null, p_tokens_out int default null, p_result jsonb default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_kind = 'full' and (select count(*) from plan_generations
      where user_id = v_me and kind = 'full' and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'You have made 10 plans today. Try again tomorrow, or edit one you have.'
      using errcode = 'P0001', hint = 'daily_limit';
  end if;
  if p_kind = 'partial' then
    if p_plan is null or not public.is_plan_participant(p_plan) then
      raise exception 'not your plan' using errcode = '42501';
    end if;
    if (select count(*) from plan_generations where plan_id = p_plan and kind = 'partial') >= 3 then
      raise exception 'This plan has used its 3 swaps. Edit the stop by hand instead.'
        using errcode = 'P0001', hint = 'plan_limit';
    end if;
  end if;
  if p_plan is not null and p_kind = 'full' and not public.is_plan_creator(p_plan) then
    raise exception 'not your plan' using errcode = '42501';
  end if;
  insert into plan_generations (user_id, plan_id, kind, request_hash, provider, model, tokens_in,
                                tokens_out, result)
  values (v_me, p_plan, p_kind, p_hash, p_provider, p_model, p_tokens_in, p_tokens_out, p_result)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.record_plan_generation(text, text, text, uuid, text, int, int, jsonb)
  from public, anon;
grant execute on function public.record_plan_generation(text, text, text, uuid, text, int, int, jsonb)
  to authenticated;

-- Plans: saving the itinerary --------------------------------------------------------------------
-- Who may edit: the creator, collaborators, and participants when the creator allows it.
create or replace function public.can_edit_plan(p_plan uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from plans p where p.id = p_plan and p.status <> 'cancelled' and (
      p.creator_id = auth.uid()
      or exists (select 1 from plan_voters v where v.plan_id = p.id and v.user_id = auth.uid()
                   and (v.role = 'collaborator' or (v.role = 'participant' and p.participants_can_edit)))));
$$;
revoke execute on function public.can_edit_plan(uuid) from public, anon;
grant execute on function public.can_edit_plan(uuid) to authenticated;

-- p_items: [{name, place_id?, listing_id?, address?, lat?, lng?, starts_at?, duration_minutes?,
--            travel_minutes?, cost_per_person?, note?, alternatives?, origin?}]
-- Returns the new version. Refuses with 40001 when someone else saved first.
create or replace function public.save_plan_itinerary(
  p_plan uuid, p_expected_version int, p_items jsonb, p_snapshot jsonb default null
)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_version int;
  v_item jsonb;
  v_pos int := 0;
  v_place places%rowtype;
begin
  if not public.can_edit_plan(p_plan) then
    raise exception 'you cannot edit this plan' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 12 then
    raise exception 'a plan has 1 to 12 stops' using errcode = '22023';
  end if;
  select version into v_version from plans where id = p_plan for update;
  if v_version <> p_expected_version then
    raise exception 'Someone else changed this plan. Reload to see their version.'
      using errcode = '40001';
  end if;

  delete from plan_stops where plan_id = p_plan;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_place := null;
    if v_item ? 'place_id' and v_item->>'place_id' is not null then
      select * into v_place from places where id = (v_item->>'place_id')::uuid and status = 'active';
      if v_place.id is null then
        raise exception 'unknown place in plan' using errcode = '22023';
      end if;
    end if;
    if v_item ? 'listing_id' and v_item->>'listing_id' is not null
       and not public.can_see_opportunity((v_item->>'listing_id')::uuid) then
      raise exception 'unknown listing in plan' using errcode = '22023';
    end if;
    insert into plan_stops (plan_id, position, starts_at, place_id, listing_id, name, address, lat, lng,
                            note, duration_minutes, travel_minutes, travel_estimated, cost_per_person,
                            cost_unverified, alternatives, origin)
    values (
      p_plan, v_pos, (v_item->>'starts_at')::timestamptz, v_place.id,
      (v_item->>'listing_id')::uuid,
      -- A catalogue place's own name and address always win over what the client sent.
      coalesce(v_place.name, left(btrim(v_item->>'name'), 80)),
      coalesce(v_place.address, left(v_item->>'address', 200)),
      coalesce(v_place.lat, (v_item->>'lat')::double precision),
      coalesce(v_place.lng, (v_item->>'lng')::double precision),
      left(v_item->>'note', 200),
      (v_item->>'duration_minutes')::int,
      (v_item->>'travel_minutes')::int,
      true,
      (v_item->>'cost_per_person')::numeric,
      coalesce((v_item->>'cost_unverified')::boolean, true),
      coalesce(v_item->'alternatives', '[]'),
      coalesce(v_item->>'origin', 'user'));
    v_pos := v_pos + 1;
  end loop;
  if p_snapshot is not null then
    update plans set original_snapshot = coalesce(original_snapshot, p_snapshot) where id = p_plan;
  end if;
  select version into v_version from plans where id = p_plan;
  return v_version;
end $$;
revoke execute on function public.save_plan_itinerary(uuid, int, jsonb, jsonb) from public, anon;
grant execute on function public.save_plan_itinerary(uuid, int, jsonb, jsonb) to authenticated;

-- Creator decides who is a collaborator, participant or viewer (never a second creator).
create or replace function public.set_plan_role(p_plan uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_plan_creator(p_plan) then
    raise exception 'only the creator can change roles' using errcode = '42501';
  end if;
  if p_role not in ('collaborator', 'participant', 'viewer') then
    raise exception 'unknown role' using errcode = '22023';
  end if;
  update plan_voters set role = p_role
    where plan_id = p_plan and user_id = p_user and role <> 'creator';
end $$;
revoke execute on function public.set_plan_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_plan_role(uuid, uuid, text) to authenticated;

-- Past and friends' plans --------------------------------------------------------------------
-- Plans accepted friends shared with friends. Only what a plan card needs: no guest names, no
-- participants' details beyond a count.
create or replace function public.friends_plans(p_limit int default 30)
returns table (id uuid, title text, starts_at timestamptz, creator_id uuid, creator_name text,
               creator_avatar text, stops jsonb, participants int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.title, p.starts_at, p.creator_id, pr.display_name, pr.avatar_url,
         coalesce((select jsonb_agg(jsonb_build_object('name', s.name, 'place_id', s.place_id)
                                    order by s.position)
                     from plan_stops s where s.plan_id = p.id), '[]'),
         (select count(*)::int from plan_voters v where v.plan_id = p.id and v.user_id is not null),
         p.created_at
    from plans p join profiles pr on pr.id = p.creator_id
   where auth.uid() is not null and p.visibility = 'friends' and p.status <> 'cancelled'
     and p.creator_id <> auth.uid()
     and exists (select 1 from friendships f where f.status = 'accepted' and (
           (f.requester_id = auth.uid() and f.addressee_id = p.creator_id)
           or (f.addressee_id = auth.uid() and f.requester_id = p.creator_id)))
   order by coalesce(p.starts_at, p.created_at) desc
   limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;
revoke execute on function public.friends_plans(int) from public, anon;
grant execute on function public.friends_plans(int) to authenticated;

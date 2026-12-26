-- v4 release 7 (ADR-069): "Give someone a good day". A plan someone shares becomes a separate record
-- built here from a short list of allowed fields. The real plan is never read by anyone else.
-- Additive: two new tables for hearts and uses, one for reports, one for the copies.

-- What one stop of a public copy may hold, and nothing else.
create or replace function public._public_stops_ok(p jsonb)
returns boolean language sql immutable set search_path = public as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) between 2 and 8 and not exists (
    select 1 from jsonb_array_elements(p) s
    where jsonb_typeof(s) <> 'object'
       or exists (select 1 from jsonb_object_keys(s) k where k not in ('place_id', 'listing_id', 'google_place_id', 'kind', 'minutes'))
       or num_nonnulls(s ->> 'place_id', s ->> 'listing_id', s ->> 'google_place_id') <> 1
       or coalesce(s ->> 'place_id', s ->> 'listing_id', '00000000-0000-0000-0000-000000000000')
            !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(s ->> 'google_place_id', 'AAAAAAAAAA') !~ '^[A-Za-z0-9_-]{10,200}$'
       or coalesce(s ->> 'kind', '') not in ('breakfast', 'lunch', 'dinner', 'food', 'movie', 'activity')
       or coalesce(s ->> 'minutes', '') !~ '^[0-9]{1,3}$')
$$;

create table if not exists public.public_plans (
  id uuid primary key default gen_random_uuid(),
  -- Never returned to anyone, admins included.
  poster_id uuid not null references public.profiles on delete cascade,
  plan_id uuid references public.plans on delete set null,
  -- Null: the names of the stops are the title.
  title text check (char_length(title) between 3 and 60),
  note text check (char_length(note) between 3 and 200),
  vibe text check (vibe in ('water', 'arty', 'active', 'cosy', 'green', 'games', 'night', 'food')),
  time_of_day text not null check (time_of_day in ('morning', 'afternoon', 'evening', 'any')),
  half_hours smallint not null check (half_hours between 1 and 48),
  budget text check (budget in ('free', 'under_20', '20_to_50', 'over_50')),
  stops jsonb not null check (public._public_stops_ok(stops)),
  status text not null default 'review' check (status in ('review', 'live', 'taken_down', 'removed')),
  -- The day after the plan: nobody can turn up while they are there.
  live_from timestamptz not null default now(),
  -- An admin has looked at it since the last report.
  cleared_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists public_plans_one_each on public.public_plans (plan_id)
  where status in ('review', 'live');
create index if not exists public_plans_poster_idx on public.public_plans (poster_id);
create index if not exists public_plans_live_idx on public.public_plans (live_from desc) where status = 'live';

create table if not exists public.public_plan_hearts (
  public_plan_id uuid not null references public.public_plans on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (public_plan_id, user_id)
);
create index if not exists public_plan_hearts_user_idx on public.public_plan_hearts (user_id);
create table if not exists public.public_plan_uses (
  public_plan_id uuid not null references public.public_plans on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (public_plan_id, user_id)
);
create index if not exists public_plan_uses_user_idx on public.public_plan_uses (user_id);
create table if not exists public.public_plan_reports (
  public_plan_id uuid not null references public.public_plans on delete cascade,
  reporter_id uuid not null references public.profiles on delete cascade,
  reason text not null check (reason in ('personal_info', 'unsafe', 'spam', 'wrong', 'other')),
  created_at timestamptz not null default now(),
  primary key (public_plan_id, reporter_id)
);
create index if not exists public_plan_reports_reporter_idx on public.public_plan_reports (reporter_id);

-- Closed: everything goes through the functions below.
do $$
declare t text;
begin
  foreach t in array array['public_plans', 'public_plan_hearts', 'public_plan_uses', 'public_plan_reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- What a planned day is made of --------------------------------------------------------------------------
-- A saved plan kept a stop's source but not how long it takes or which listing it is, so a copy could only
-- guess. `range` sits in the provenance: our own price range, never Google's.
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
      provenance = v_item->'provenance',
      duration_minutes = case when v_item->>'minutes' ~ '^[0-9]{1,3}$' and (v_item->>'minutes')::int between 5 and 720
        then (v_item->>'minutes')::int else duration_minutes end,
      listing_id = coalesce((select l.id from opportunities l where l.id::text = v_item->>'listing_id'
        and l.status = 'published' and l.audience = 'public'), listing_id)
    where id = (select id from plan_stops where plan_id = p_plan order by position offset v_pos limit 1);
    if found then v_n := v_n + 1; end if;
    v_pos := v_pos + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.set_plan_stop_sources(uuid, jsonb) from public, anon;
grant execute on function public.set_plan_stop_sources(uuid, jsonb) to authenticated;

-- A stop moved somewhere else is no longer the place its old source names.
create or replace function public._stop_moved()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.provider, new.provider_place_id, new.listing_id, new.provenance)
     is not distinct from (old.provider, old.provider_place_id, old.listing_id, old.provenance) then
    new.provider := null; new.provider_place_id := null; new.listing_id := null; new.provenance := null;
  end if;
  return new;
end $$;
drop trigger if exists plan_stops_moved on public.plan_stops;
create trigger plan_stops_moved before update on public.plan_stops for each row
  when ((new.place_id, new.name, new.address) is distinct from (old.place_id, old.name, old.address))
  execute function public._stop_moved();

-- The copy ------------------------------------------------------------------------------------------------
-- Reads a real plan and keeps only what may be public. `left_out` is for the person sharing.
-- A stop stays only when it is a public place: ours and not one a member added by address, a listing that
-- runs for two weeks or more (one evening's event would give the date away), or a place on Google Maps.
create or replace function public._public_copy(p_plan uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with s as (
    select s.*, row_number() over (order by s.position, s.created_at) as n,
           s.starts_at at time zone 'Asia/Singapore' as local,
           coalesce(s.duration_minutes, 60) as mins,
           -- The top of our own range, so nobody is told a day is cheaper than it is.
           coalesce(s.cost_per_person, case when s.provenance #>> '{range,max}' ~ '^[0-9]{1,5}([.][0-9]{1,2})?$'
             then (s.provenance #>> '{range,max}')::numeric end) as price,
           p.id is not null as our_place, l.id is not null as our_listing,
           case
             when p.id is not null then 'keep'
             when s.place_id is not null then 'added'
             when l.id is not null then 'keep'
             when s.listing_id is not null then 'one_day'
             when s.provider = 'google_places' and s.provider_place_id ~ '^[A-Za-z0-9_-]{10,200}$' then 'keep'
             else 'private' end as fate
    from plan_stops s
    left join places p on p.id = s.place_id and p.status = 'active' and p.source is distinct from 'community'
    left join opportunities l on l.id = s.listing_id and s.place_id is null and l.status = 'published'
      and l.audience = 'public' and not l.is_sample
      and (l.when_text is not null or l.starts_at is null or l.ends_at - l.starts_at >= interval '14 days')
    where s.plan_id = p_plan
  ), kept as (select *, (sum(price) over ()) as cost, count(price) over () as priced, count(*) over () as many
              from s where fate = 'keep')
  select jsonb_build_object(
    'copy', jsonb_build_object(
      'stops', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'place_id', case when k.our_place then k.place_id end,
          'listing_id', case when not k.our_place and k.our_listing then k.listing_id end,
          'google_place_id', case when not k.our_place and not k.our_listing then k.provider_place_id end,
          'kind', case
             when k.stop_kind = 'movie' then 'movie'
             when k.stop_kind = 'meal' or exists (select 1 from places x where x.id = k.place_id and x.category in ('hawker', 'restaurant', 'cafe', 'dessert')) then
               case when k.local is null then 'food' when k.local::time < '10:30' then 'breakfast'
                    when k.local::time between '10:30' and '15:00' then 'lunch'
                    when k.local::time >= '17:00' then 'dinner' else 'food' end
             else 'activity' end,
          'minutes', least(720, greatest(15, (round(k.mins / 15.0) * 15)::int)))) order by k.n) from kept k), '[]'),
      'time_of_day', coalesce((select case when k.local::time < '12:00' then 'morning' when k.local::time < '17:00' then 'afternoon' else 'evening' end
                               from kept k where k.local is not null order by k.n limit 1), 'any'),
      'half_hours', least(48, greatest(1, coalesce(
          (select round(extract(epoch from max(k.local + make_interval(mins => k.mins)) - min(k.local)) / 1800)::int
             from kept k having count(*) = count(k.local)),
          (select round(sum(k.mins) / 30.0)::int from kept k), 1))),
      -- Only when every stop has a price. A guess would be worse than nothing.
      'budget', (select case when k.priced < k.many then null when k.cost = 0 then 'free' when k.cost <= 20 then 'under_20'
                             when k.cost <= 50 then '20_to_50' else 'over_50' end from kept k limit 1)),
    'left_out', coalesce((select jsonb_agg(jsonb_build_object('name', s.name, 'why', s.fate) order by s.n) from s where s.fate <> 'keep'), '[]'))
$$;

-- The words people add. Checked here, then read by a person before anyone else sees them.
create or replace function public._public_words(p_plan uuid, p_text text, p_max int)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  t text := nullif(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), '');
  flat text;
begin
  if t is null then return null; end if;
  if char_length(t) not between 3 and p_max then
    raise exception 'use 3 to % characters', p_max using errcode = '22023';
  end if;
  if contains_profanity(t) then raise exception 'please keep it clean' using errcode = '22023'; end if;
  if t ~* '(https?:|www\.|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]|(^|\s)@[a-z0-9_.]{3,}|(\d[ -]?){6,})' then
    raise exception 'please leave out links, usernames, phone numbers and postal codes' using errcode = '22023';
  end if;
  flat := ' ' || lower(regexp_replace(t, '[^[:alnum:]]+', ' ', 'g')) || ' ';
  if exists (
    select 1 from (
      select unnest(array[f.display_name, split_part(f.display_name, ' ', 1), f.username::text]) as w
      from profiles f where f.id = auth.uid()
        or f.id in (select creator_id from plans where id = p_plan)
        or f.id in (select user_id from plan_voters where plan_id = p_plan)
        or f.id in (select user_id from plan_invitees where plan_id = p_plan)
      union all select v.display_name from plan_voters v where v.plan_id = p_plan
      union all select g.name from groups g join plans p on p.group_id = g.id where p.id = p_plan
    ) x where char_length(btrim(w)) >= 3
      and strpos(flat, ' ' || btrim(lower(regexp_replace(w, '[^[:alnum:]]+', ' ', 'g'))) || ' ') > 0
  ) then
    raise exception 'please leave out names, yours too' using errcode = '22023';
  end if;
  return t;
end;
$$;

-- What everyone sees, from the stored copy. The only door out.
create or replace function public._public_json(r public.public_plans, p_me uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'title', r.title, 'note', r.note, 'vibe', r.vibe,
    'time_of_day', r.time_of_day, 'half_hours', r.half_hours, 'budget', r.budget,
    'stops', (select coalesce(jsonb_agg(s order by n), '[]') from jsonb_array_elements(r.stops) with ordinality e(s, n)
              where s ? 'google_place_id'
                 or exists (select 1 from places p where p.id = (s ->> 'place_id')::uuid and p.status = 'active')
                 or exists (select 1 from opportunities o where o.id = (s ->> 'listing_id')::uuid and o.status = 'published'
                              and o.audience = 'public' and coalesce(o.ends_at, 'infinity') > now())),
    'hearted', exists (select 1 from public_plan_hearts h where h.public_plan_id = r.id and h.user_id = p_me),
    'mine', r.poster_id = p_me)
$$;

-- Bars and the like stay out of sight for the people they are hidden from everywhere else.
create or replace function public._public_plan_ok(r public.public_plans)
returns boolean language sql stable security definer set search_path = public as $$
  select r.status = 'live' and r.live_from <= now()
    and (can_see_adult_places() or not exists (
      select 1 from jsonb_array_elements(r.stops) s join places p on p.id = (s ->> 'place_id')::uuid where p.adults_only))
$$;

-- Sharing -------------------------------------------------------------------------------------------------
create or replace function public._check_can_share(p_plan uuid)
returns public.plans language plpgsql stable security definer set search_path = public as $$
declare p plans;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into p from plans where id = p_plan;
  if p.id is null or p.creator_id <> auth.uid() then
    raise exception 'only the person who made a plan can share it' using errcode = '42501';
  end if;
  if p.status = 'cancelled' or not (p.status = 'locked' or coalesce(
       (select max(s.starts_at) from plan_stops s where s.plan_id = p.id), p.starts_at) < now()) then
    raise exception 'confirm the plan first, or share it after you have been' using errcode = '22023';
  end if;
  return p;
end;
$$;

-- Exactly what would be public, before anything is. Stores nothing.
create or replace function public.preview_public_plan(p_plan uuid, p_title text default null, p_note text default null, p_vibe text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c jsonb; r public_plans; v_title text; v_note text;
begin
  perform _check_can_share(p_plan);
  c := _public_copy(p_plan);
  v_title := _public_words(p_plan, p_title, 60);
  v_note := _public_words(p_plan, p_note, 200);
  r.title := v_title; r.note := v_note; r.vibe := p_vibe;
  r.time_of_day := c #>> '{copy,time_of_day}'; r.half_hours := (c #>> '{copy,half_hours}')::smallint;
  r.budget := c #>> '{copy,budget}'; r.stops := c #> '{copy,stops}'; r.poster_id := auth.uid();
  return jsonb_build_object('plan', _public_json(r, null) - 'id' - 'mine' - 'hearted', 'left_out', c -> 'left_out',
    'read_first', v_title is not null or v_note is not null
      or exists (select 1 from jsonb_array_elements(r.stops) s where s ? 'google_place_id'));
end;
$$;

create or replace function public.post_public_plan(p_plan uuid, p_title text default null, p_note text default null, p_vibe text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_me uuid := auth.uid(); p plans; c jsonb; r public_plans; v_end timestamptz;
begin
  p := _check_can_share(p_plan);
  c := _public_copy(p_plan);
  if jsonb_array_length(c #> '{copy,stops}') < 2 then
    raise exception 'a shared plan needs two public places' using errcode = '22023';
  end if;
  if jsonb_array_length(c #> '{copy,stops}') > 8 then
    raise exception 'a shared plan holds up to eight stops' using errcode = '22023';
  end if;
  if exists (select 1 from public_plans x where x.plan_id = p_plan and x.status in ('review', 'live')) then
    raise exception 'you have shared this plan already' using errcode = '23505';
  end if;
  if exists (select 1 from public_plans x where x.plan_id = p_plan and x.status = 'removed') then
    raise exception 'our team took this one down, so it cannot be shared again' using errcode = '42501';
  end if;
  perform count_action(v_me, 'share_plan', 3, 'that is three shared plans today; try again tomorrow');
  r.title := _public_words(p_plan, p_title, 60);
  r.note := _public_words(p_plan, p_note, 200);
  select greatest(max(s.starts_at), p.starts_at) into v_end from plan_stops s where s.plan_id = p_plan;
  insert into public_plans (poster_id, plan_id, title, note, vibe, time_of_day, half_hours, budget, stops, status, live_from)
  values (v_me, p_plan, r.title, r.note, p_vibe, c #>> '{copy,time_of_day}', (c #>> '{copy,half_hours}')::smallint,
    c #>> '{copy,budget}', c #> '{copy,stops}',
    -- Someone's own words, or a place we do not hold: a person looks first.
    case when r.title is null and r.note is null
           and not exists (select 1 from jsonb_array_elements(c #> '{copy,stops}') s where s ? 'google_place_id')
         then 'live' else 'review' end,
    -- Midnight in Singapore after the plan's day, when that is still to come.
    greatest(now(), (date_trunc('day', v_end at time zone 'Asia/Singapore') + interval '1 day') at time zone 'Asia/Singapore'))
  returning * into r;
  return jsonb_build_object('id', r.id, 'status', r.status, 'live_now', r.status = 'live' and r.live_from <= now());
end;
$$;

create or replace function public.take_down_public_plan(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  update public_plans set status = 'taken_down' where id = p_id and poster_id = auth.uid() and status in ('review', 'live');
  if not found then raise exception 'that plan is not up' using errcode = 'P0002'; end if;
end;
$$;

-- Yours, with the private thank-you: how many people used it. Nobody else sees a number.
create or replace function public.my_public_plans()
returns table (id uuid, plan_id uuid, status text, live_from timestamptz, used int, plan jsonb)
language sql stable security definer set search_path = public as $$
  select r.id, r.plan_id, r.status, r.live_from,
         (select count(*)::int from public_plan_uses u where u.public_plan_id = r.id), _public_json(r, auth.uid())
  from public_plans r where r.poster_id = auth.uid() and r.status <> 'taken_down' order by r.created_at desc
$$;

-- Reading and using ---------------------------------------------------------------------------------------
-- Newest first. Never by hearts: this is not a competition.
create or replace function public.public_plans_feed(p_id uuid default null, p_limit int default 30)
returns setof jsonb language sql stable security definer set search_path = public as $$
  select x.j from (
    select _public_json(r, auth.uid()) as j, r.live_from, r.id
    from public_plans r
    where auth.uid() is not null and (p_id is null or r.id = p_id) and _public_plan_ok(r)
    order by r.live_from desc, r.id limit least(greatest(coalesce(p_limit, 30), 1), 60)
  ) x where jsonb_array_length(x.j -> 'stops') >= 2 order by x.live_from desc, x.id
$$;

create or replace function public._live_public_plan(p_id uuid)
returns public.public_plans language plpgsql stable security definer set search_path = public as $$
declare r public_plans;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into r from public_plans where id = p_id;
  if r.id is null or not _public_plan_ok(r) then
    raise exception 'that plan is not there any more' using errcode = 'P0002';
  end if;
  return r;
end;
$$;

create or replace function public.heart_public_plan(p_id uuid, p_on boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform _live_public_plan(p_id);
  if p_on then
    perform count_action(auth.uid(), 'heart_public_plan', 100, 'that is a lot of hearts for one day; try again tomorrow');
    insert into public_plan_hearts (public_plan_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  else
    delete from public_plan_hearts where public_plan_id = p_id and user_id = auth.uid();
  end if;
end;
$$;

create or replace function public.use_public_plan(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare r public_plans;
begin
  r := _live_public_plan(p_id);
  if r.poster_id <> auth.uid() then
    insert into public_plan_uses (public_plan_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  end if;
end;
$$;

create or replace function public.report_public_plan(p_id uuid, p_reason text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare r public_plans;
begin
  r := _live_public_plan(p_id);
  if r.poster_id = auth.uid() then raise exception 'this one is yours; take it down instead' using errcode = '22023'; end if;
  perform count_action(auth.uid(), 'report_public_plan', 20, 'that is a lot of reports for one day; try again tomorrow');
  insert into public_plan_reports (public_plan_id, reporter_id, reason) values (p_id, auth.uid(), p_reason) on conflict do nothing;
  if (select count(*) from public_plan_reports x where x.public_plan_id = p_id and x.created_at > coalesce(r.cleared_at, '-infinity')) >= 3 then
    update public_plans set status = 'review' where id = p_id;
  end if;
end;
$$;

-- Admins --------------------------------------------------------------------------------------------------
-- What to read, and why. Never who shared it.
create or replace function public.public_plan_queue()
returns table (id uuid, plan jsonb, reports text[], waiting boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return query
    select r.id, _public_json(r, null) - 'mine' - 'hearted',
           coalesce((select array_agg(x.reason order by x.created_at) from public_plan_reports x
                     where x.public_plan_id = r.id and x.created_at > coalesce(r.cleared_at, '-infinity')), '{}'), r.status = 'review'
    from public_plans r
    where r.status = 'review' or (r.status = 'live' and exists (
      select 1 from public_plan_reports x where x.public_plan_id = r.id and x.created_at > coalesce(r.cleared_at, '-infinity')))
    order by r.created_at limit 50;
end;
$$;

create or replace function public.review_public_plan(p_id uuid, p_keep boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform require_admin();
  update public_plans set status = case when p_keep then 'live' else 'removed' end, cleared_at = now()
    where id = p_id and status in ('review', 'live');
  if not found then raise exception 'that plan is not up' using errcode = 'P0002'; end if;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['preview_public_plan(uuid, text, text, text)', 'post_public_plan(uuid, text, text, text)',
    'take_down_public_plan(uuid)', 'my_public_plans()', 'public_plans_feed(uuid, int)', 'heart_public_plan(uuid, boolean)',
    'use_public_plan(uuid)', 'report_public_plan(uuid, text)', 'public_plan_queue()', 'review_public_plan(uuid, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  foreach f in array array['_public_stops_ok(jsonb)', '_public_copy(uuid)', '_public_words(uuid, text, int)', '_public_json(public.public_plans, uuid)',
    '_public_plan_ok(public.public_plans)', '_check_can_share(uuid)', '_live_public_plan(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Your own copy of your data ------------------------------------------------------------------------------
alter function public.export_my_data() rename to export_my_data_v15;
revoke execute on function public.export_my_data_v15() from public, anon, authenticated;
grant execute on function public.export_my_data_v15() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v15() || jsonb_build_object(
    'shared_plans', (select coalesce(jsonb_agg(jsonb_build_object('title', r.title, 'note', r.note, 'vibe', r.vibe,
         'stops', r.stops, 'state', r.status, 'on', r.created_at::date) order by r.created_at), '[]')
         from public_plans r where r.poster_id = auth.uid()),
    'shared_plans_hearted', (select coalesce(jsonb_agg(h.public_plan_id), '[]') from public_plan_hearts h where h.user_id = auth.uid()),
    'shared_plans_used', (select coalesce(jsonb_agg(h.public_plan_id), '[]') from public_plan_uses h where h.user_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

notify pgrst, 'reload schema';

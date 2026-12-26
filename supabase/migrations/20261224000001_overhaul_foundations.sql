-- Master overhaul, foundations (founder brief 2026-12-18, ADR-054).
--
-- Additive only: no table, column or row is removed. Old columns stay; the app stops using
-- some of them instead. Reverse with supabase/rollbacks/20261224000001_overhaul_foundations.sql.
--
--   places.weather / opportunities.weather   indoor | sheltered | outdoor, null when unknown
--   places.cost_band / opportunities.cost_band free | under_10 | under_25 | over_25 (generated)
--   opportunities.starts_on / ends_on          Singapore dates (generated from the timestamps)
--   community_events                           OnePA / CC strip; sample rows hidden by the app
--   plans.visibility / original_snapshot / version / participants_can_edit / generated_by
--   plan_voters.role                           creator | collaborator | participant | viewer
--   plan_stops: duration, travel, cost, alternatives, origin
--   plan_generations                           rate limit, cache and token log for the planner
--   messages.deleted_at                        soft delete
--   storage bucket avatars                     users write only under avatars/<their id>/

-- Weather -------------------------------------------------------------------------------------
alter table public.places add column if not exists weather text
  check (weather is null or weather in ('indoor', 'sheltered', 'outdoor'));
alter table public.opportunities add column if not exists weather text
  check (weather is null or weather in ('indoor', 'sheltered', 'outdoor'));

-- Backfill only where it is reliable (decision D4): the curated indoor flag, and kinds whose
-- weather is part of what they are. Everything else stays null (listed for manual tagging).
update public.places set weather = 'indoor'
  where weather is null and indoor;
update public.places set weather = 'sheltered'
  where weather is null and kind = 'hawker';
update public.places set weather = 'outdoor'
  where weather is null
    and kind in ('reserve', 'coast', 'garden', 'allotment', 'therapeutic', 'playground', 'park',
                 'fitness', 'golf');
update public.places set weather = 'indoor'
  where weather is null
    and kind in ('library', 'mall', 'cinema', 'escape_room', 'vr', 'arcade', 'casino', 'museum');

-- Cost bands (decision D5) ----------------------------------------------------------------------
-- Generated, so they can never drift from the curated price fields.
alter table public.places add column if not exists cost_band text generated always as (
  case price_band when 0 then 'free' when 1 then 'under_10' when 2 then 'under_25' else 'over_25' end
) stored;

alter table public.opportunities add column if not exists cost_band text generated always as (
  case
    when price_type = 'free' then 'free'
    when price_max is not null and price_max = 0 then 'free'
    when price_max is not null and price_max <= 10 then 'under_10'
    when price_max is not null and price_max <= 25 then 'under_25'
    when price_max is not null then 'over_25'
    when price_min is not null and price_min > 25 then 'over_25'
    else null
  end
) stored;

-- Event dates in Singapore time -----------------------------------------------------------------
alter table public.opportunities add column if not exists starts_on date generated always as (
  (starts_at at time zone 'Asia/Singapore')::date
) stored;
alter table public.opportunities add column if not exists ends_on date generated always as (
  (coalesce(ends_at, starts_at) at time zone 'Asia/Singapore')::date
) stored;

create index if not exists places_weather_idx on public.places (weather);
create index if not exists places_cost_band_idx on public.places (cost_band);
create index if not exists opportunities_weather_idx on public.opportunities (weather);
create index if not exists opportunities_cost_band_idx on public.opportunities (cost_band);
create index if not exists opportunities_starts_on_idx on public.opportunities (starts_on);

grant select (weather, cost_band) on public.places to anon, authenticated;
grant select (weather, cost_band, starts_on, ends_on) on public.opportunities to anon, authenticated;
grant update (weather) on public.places to authenticated;

-- Community events (OnePA and CC strip) ------------------------------------------------------
create table if not exists public.community_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  starts_at timestamptz,
  venue text check (venue is null or char_length(venue) <= 160),
  url text check (url is null or url ~ '^https://'),
  source text not null default 'admin' check (char_length(source) <= 60),
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists community_events_starts_at_idx on public.community_events (starts_at);
alter table public.community_events enable row level security;
create policy community_events_select on public.community_events for select to anon, authenticated
  using (true);
create policy community_events_admin on public.community_events for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.community_events to anon, authenticated;
grant insert, update, delete on public.community_events to authenticated;

-- Three clearly fake rows so the strip can be developed. The app hides is_sample rows unless
-- its dev flag is on, so they never appear as real events.
insert into public.community_events (title, starts_at, venue, url, source, is_sample)
select * from (values
  ('SAMPLE · Neighbourhood board games night', now() + interval '5 days', 'SAMPLE · Your CC',
   'https://www.onepa.gov.sg/events', 'sample', true),
  ('SAMPLE · Morning qigong in the park', now() + interval '8 days', 'SAMPLE · Your CC',
   'https://www.onepa.gov.sg/events', 'sample', true),
  ('SAMPLE · Community garden open day', now() + interval '12 days', 'SAMPLE · Your CC',
   'https://www.onepa.gov.sg/events', 'sample', true)
) v(title, starts_at, venue, url, source, is_sample)
where not exists (select 1 from public.community_events where is_sample);

-- Plans: visibility, snapshot, version, roles ------------------------------------------------
alter table public.plans add column if not exists visibility text not null default 'private'
  check (visibility in ('private', 'friends'));
alter table public.plans add column if not exists original_snapshot jsonb;
alter table public.plans add column if not exists version int not null default 1;
alter table public.plans add column if not exists participants_can_edit boolean not null default false;
alter table public.plans add column if not exists generated_by text
  check (generated_by is null or generated_by in ('ranker', 'ai'));
alter table public.plans add column if not exists summary text
  check (summary is null or char_length(summary) <= 600);
alter table public.plans add column if not exists budget_per_person numeric(10, 2)
  check (budget_per_person is null or budget_per_person >= 0);
create index if not exists plans_visibility_idx on public.plans (creator_id, visibility);

grant select (visibility, original_snapshot, version, participants_can_edit, generated_by, summary,
  budget_per_person) on public.plans to authenticated;
grant update (visibility, participants_can_edit, summary, budget_per_person) on public.plans
  to authenticated;

alter table public.plan_voters add column if not exists role text not null default 'participant'
  check (role in ('creator', 'collaborator', 'participant', 'viewer'));
update public.plan_voters v set role = 'creator'
  from public.plans p where p.id = v.plan_id and p.creator_id = v.user_id and v.role <> 'creator';

alter table public.plan_stops add column if not exists duration_minutes int
  check (duration_minutes is null or duration_minutes between 5 and 720);
alter table public.plan_stops add column if not exists travel_minutes int
  check (travel_minutes is null or travel_minutes between 0 and 240);
alter table public.plan_stops add column if not exists travel_estimated boolean not null default true;
alter table public.plan_stops add column if not exists cost_per_person numeric(10, 2)
  check (cost_per_person is null or cost_per_person >= 0);
alter table public.plan_stops add column if not exists cost_unverified boolean not null default true;
alter table public.plan_stops add column if not exists alternatives jsonb not null default '[]'
  check (jsonb_typeof(alternatives) = 'array');
alter table public.plan_stops add column if not exists origin text not null default 'user'
  check (origin in ('user', 'ranker', 'ai'));
alter table public.plan_stops add column if not exists listing_id uuid
  references public.opportunities on delete set null;
create index if not exists plan_stops_plan_idx on public.plan_stops (plan_id, position);
create index if not exists plan_stops_place_idx on public.plan_stops (place_id);
create index if not exists plan_stops_listing_idx on public.plan_stops (listing_id);

-- Bump the plan's version on every itinerary change, so two editors cannot silently overwrite
-- each other (the save sends the version it started from; see save_plan_itinerary()).
create or replace function public.plan_version_bump()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update plans set version = version + 1
    where id = coalesce(new.plan_id, old.plan_id);
  return null;
end $$;
revoke all on function public.plan_version_bump() from public, anon, authenticated;
drop trigger if exists plan_stops_version on public.plan_stops;
create trigger plan_stops_version after insert or update or delete on public.plan_stops
  for each row execute function public.plan_version_bump();

-- Friends may read plans shared with friends (and their stops), never anyone else's.
create policy plans_select_friends on public.plans for select to authenticated
  using (visibility = 'friends' and creator_id <> auth.uid()
         and public.are_friends(auth.uid(), creator_id));
create policy plan_stops_select_friends on public.plan_stops for select to authenticated
  using (exists (
    select 1 from public.plans p
    where p.id = plan_id and p.visibility = 'friends' and p.creator_id <> auth.uid()
      and public.are_friends(auth.uid(), p.creator_id)));

-- Planner usage: limits, cache, token log --------------------------------------------------------
create table if not exists public.plan_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  plan_id uuid references public.plans on delete set null,
  kind text not null check (kind in ('full', 'partial')),
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  provider text not null check (provider in ('ranker', 'ai')),
  model text check (model is null or char_length(model) <= 80),
  tokens_in int check (tokens_in is null or tokens_in >= 0),
  tokens_out int check (tokens_out is null or tokens_out >= 0),
  result jsonb,
  created_at timestamptz not null default now()
);
create index if not exists plan_generations_user_idx on public.plan_generations (user_id, created_at desc);
create index if not exists plan_generations_hash_idx on public.plan_generations (request_hash, created_at desc);
create index if not exists plan_generations_plan_idx on public.plan_generations (plan_id);
alter table public.plan_generations enable row level security;
create policy plan_generations_select on public.plan_generations for select to authenticated
  using (user_id = auth.uid());
grant select on public.plan_generations to authenticated;

-- Messages: soft delete --------------------------------------------------------------------------
alter table public.messages add column if not exists deleted_at timestamptz;
grant select (deleted_at) on public.messages to authenticated;

-- Avatars ---------------------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;

    execute $p$create policy avatars_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy avatars_update on storage.objects for update to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
      with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy avatars_delete on storage.objects for delete to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end $$;

-- Only a path under the owner's own folder (or one of the generated defaults) may be stored.
alter table public.profiles add constraint profiles_avatar_path_check check (
  avatar_url is null
  or avatar_url !~ '^avatars/'
  or avatar_url ~ ('^avatars/' || id::text || '/[A-Za-z0-9._-]+$')
) not valid;

-- The server role reaches every table (ADR-041).
grant select, insert, update, delete on public.community_events, public.plan_generations to service_role;

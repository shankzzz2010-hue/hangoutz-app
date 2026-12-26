-- Kaki schema (spec section 7). Tables only; functions, RLS and RPCs follow in later files.
-- Additions beyond the spec, each explained in docs/database.md:
--   profiles.age_confirmed_at, mrt_stations.all_codes, plans.locked_at, plan_invitees,
--   guest_hearts, events, rate_limits.

create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- profiles: 1:1 with auth.users ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username extensions.citext unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 30),
  avatar_url text,
  hearts_visibility text not null default 'friends'
    check (hearts_visibility in ('friends', 'private')),
  -- Self-declared "I am 13 or older" (spec section 9, minors). Stored as a timestamp only.
  age_confirmed_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.friendships (
  requester_id uuid references public.profiles on delete cascade,
  addressee_id uuid references public.profiles on delete cascade,
  -- 'blocked' rows: requester = the person who blocked, addressee = the blocked person.
  status text not null check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create index friendships_addressee_idx on public.friendships (addressee_id);

create table public.mrt_stations (
  code text primary key,
  name text not null,
  lines text[] not null,
  all_codes text[] not null default '{}',
  lat double precision not null,
  lng double precision not null
);

create table public.places (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category text not null check (category in (
    'cafe', 'hawker', 'restaurant', 'dessert', 'workshop', 'outdoor', 'museum', 'sport',
    'shopping', 'event', 'other')),
  description text not null,
  address text not null,
  postal_code text check (postal_code is null or postal_code ~ '^\d{6}$'),
  area text not null,
  region text not null default 'west',
  lat double precision not null check (lat between 1.15 and 1.48),
  lng double precision not null check (lng between 103.59 and 104.1),
  nearest_mrt text references public.mrt_stations (code),
  walk_minutes int check (walk_minutes is null or walk_minutes between 0 and 120),
  price_band int not null check (price_band between 0 and 4),
  tags text[] not null default '{}' check (tags <@ array[
    'under_10', 'free', 'rainy_day', 'supper', 'near_campus', 'hawker', 'hidden_gem',
    'public_holiday']::text[]),
  indoor boolean not null default false,
  opening_hours jsonb,
  photo_path text,
  photo_credit text,
  google_place_id text,
  status text not null default 'active' check (status in ('active', 'closed', 'hidden')),
  last_verified_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index places_tags_idx on public.places using gin (tags);
create index places_area_idx on public.places (area);
create index places_category_idx on public.places (category);
create index places_status_idx on public.places (status);

create table public.hearts (
  user_id uuid references public.profiles on delete cascade,
  place_id uuid references public.places on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
create index hearts_place_idx on public.hearts (place_id);

create table public.visits (
  user_id uuid references public.profiles on delete cascade,
  place_id uuid references public.places on delete cascade,
  visited_on date not null default current_date,
  primary key (user_id, place_id)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);
create index groups_owner_idx on public.groups (owner_id);

create table public.group_members (
  group_id uuid references public.groups on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles on delete cascade,
  group_id uuid references public.groups on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  starts_at timestamptz,
  budget_max int check (budget_max is null or budget_max between 0 and 4),
  areas text[] not null default '{}',
  tags text[] not null default '{}',
  share_code text unique not null check (share_code ~ '^[0-9A-Za-z]{8}$'),
  status text not null default 'voting' check (status in ('voting', 'locked', 'cancelled')),
  locked_place_id uuid references public.places,
  locked_at timestamptz,
  vote_deadline timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'locked') = (locked_place_id is not null))
);
create index plans_creator_idx on public.plans (creator_id);
create index plans_group_idx on public.plans (group_id);

-- Friends picked one by one for a plan (the spec's "group or pick friends").
create table public.plan_invitees (
  plan_id uuid references public.plans on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  primary key (plan_id, user_id)
);
create index plan_invitees_user_idx on public.plan_invitees (user_id);

create table public.plan_options (
  plan_id uuid references public.plans on delete cascade,
  place_id uuid references public.places on delete cascade,
  position int not null,
  score numeric,
  primary key (plan_id, place_id)
);

create table public.plan_voters (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans on delete cascade,
  user_id uuid references public.profiles on delete set null,
  guest_token_hash text check (guest_token_hash is null or guest_token_hash ~ '^[0-9a-f]{64}$'),
  display_name text not null check (char_length(display_name) between 1 and 30),
  created_at timestamptz not null default now(),
  unique (plan_id, user_id),
  unique (plan_id, guest_token_hash)
);
create index plan_voters_guest_idx on public.plan_voters (guest_token_hash);

create table public.votes (
  voter_id uuid references public.plan_voters on delete cascade,
  plan_id uuid not null references public.plans on delete cascade,
  place_id uuid references public.places on delete cascade,
  value smallint not null check (value in (-1, 0, 1)),
  updated_at timestamptz not null default now(),
  primary key (voter_id, place_id)
);
create index votes_plan_idx on public.votes (plan_id);

-- Hearts a guest made on the web vote page; merged into `hearts` by claim-guest.
create table public.guest_hearts (
  guest_token_hash text not null check (guest_token_hash ~ '^[0-9a-f]{64}$'),
  place_id uuid references public.places on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guest_token_hash, place_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places on delete cascade,
  reporter_id uuid references public.profiles on delete set null,
  reason text not null check (reason in ('closed', 'wrong_info', 'inappropriate', 'other')),
  note text check (note is null or char_length(note) <= 500),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.admins (
  user_id uuid primary key references public.profiles on delete cascade
);

-- First-party analytics (spec section 9). No third-party trackers.
create table public.events (
  id bigint generated always as identity primary key,
  name text not null,
  user_id uuid references public.profiles on delete set null,
  plan_id uuid references public.plans on delete set null,
  created_at timestamptz not null default now()
);
create index events_name_created_idx on public.events (name, created_at);

-- Fixed-window rate limiting for public endpoints (cast-vote: 30 requests / 10 minutes).
create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits int not null
);

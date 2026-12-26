-- Spec v2 Phase 2: the opportunity model (spec sections 7 and 9).
--
-- One `opportunities` table for every kind of listing (events, volunteering, projects,
-- programmes, places ...), with related tables only where a kind needs more:
--   organisations / organisation_members   who runs things, and who may act for them
--   opportunity_categories                  controlled, admin-editable category list
--   opportunity_occurrences                 extra dates for recurring listings
--   opportunity_participation               a person's own save / registration tracker
-- (The spec's "events" table is called opportunity_occurrences here: `events` already holds
-- first-party analytics. See ADR-031.)
--
-- Trust rules enforced in the database, not only in the app:
--   * only published listings are public; submitters see their own pending ones;
--   * only admins publish, reject, verify, or label a listing as admin-curated or verified-organiser;
--   * "verified" is never stored on a listing: it is derived from organisations.verified_at;
--   * participation rows are private to their owner and only they set them; the app records
--     opening a registration link as link_opened, and nothing automatic ever records registered.

-- Organisations -----------------------------------------------------------------------------

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  kind text not null check (kind in ('community_group', 'nonprofit', 'school', 'government',
                                     'company', 'interest_group', 'other')),
  description text check (description is null or char_length(description) <= 2000),
  website_url text check (website_url is null or website_url ~ '^https://[^\s]+$'),
  area text check (area is null or char_length(area) <= 80),
  status text not null default 'pending' check (status in ('pending', 'published', 'rejected')),
  verified_at timestamptz,
  verified_by uuid references public.profiles on delete set null,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Only a published organisation can carry a verification.
  constraint organisations_verified_published check (verified_at is null or status = 'published')
);
create trigger organisations_touch before update on public.organisations
  for each row execute function public.touch_updated_at();

create table public.organisation_members (
  organisation_id uuid not null references public.organisations on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor')),
  created_at timestamptz not null default now(),
  primary key (organisation_id, user_id)
);
create index organisation_members_user_idx on public.organisation_members (user_id);

create or replace function public.is_org_member(p_org uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid is not null and p_org is not null
     and exists (select 1 from organisation_members where organisation_id = p_org and user_id = uid);
$$;

-- Categories ----------------------------------------------------------------------------------

create table public.opportunity_categories (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  label text not null check (char_length(label) between 2 and 60),
  sort smallint not null default 100
);
-- Keep in step with CATEGORIES in packages/shared/src/opportunities.ts (a shared test checks).
insert into public.opportunity_categories (key, label, sort) values
  ('arts_culture', 'Arts and culture', 10),
  ('community', 'Community and neighbourhood', 20),
  ('social_impact', 'Social impact', 30),
  ('environment', 'Environment and sustainability', 40),
  ('education', 'Learning and education', 50),
  ('career_skills', 'Careers and skills', 60),
  ('tech_innovation', 'Technology and innovation', 70),
  ('sports_fitness', 'Sports and fitness', 80),
  ('outdoors', 'Outdoors and nature', 90),
  ('health_wellbeing', 'Health and wellbeing', 100),
  ('music_performance', 'Music and performance', 110),
  ('food', 'Food', 120),
  ('games_hobbies', 'Games and hobbies', 130),
  ('study_spaces', 'Study and work spaces', 140),
  ('other', 'Other', 999);

-- Opportunities -------------------------------------------------------------------------------

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  type text not null check (type in ('event', 'workshop', 'volunteering', 'project', 'programme',
                                     'competition', 'internship', 'community', 'place', 'opportunity')),
  category text not null references public.opportunity_categories on update cascade,
  description text not null check (char_length(btrim(description)) between 10 and 5000),

  organisation_id uuid references public.organisations on delete set null,
  -- Shown when there is no organisation account (e.g. an external listing). Never invented.
  organiser_name text not null check (char_length(btrim(organiser_name)) between 2 and 120),
  -- Links a "place" listing to the places directory (map, hearts) when it has one.
  place_id uuid references public.places on delete set null,

  location_name text check (location_name is null or char_length(location_name) <= 140),
  address text check (address is null or char_length(address) <= 300),
  area text check (area is null or char_length(area) <= 80),
  postal_code text check (postal_code is null or postal_code ~ '^[0-9]{6}$'),
  lat double precision check (lat is null or lat between 1.15 and 1.48),
  lng double precision check (lng is null or lng between 103.6 and 104.1),
  nearest_mrt text check (nearest_mrt is null or char_length(nearest_mrt) <= 80),
  is_online boolean not null default false,

  starts_at timestamptz,
  ends_at timestamptz,
  registration_opens_at timestamptz,
  registration_deadline timestamptz,

  price_type text check (price_type in ('free', 'paid', 'donation', 'varies')),
  price_min numeric(10, 2) check (price_min is null or price_min >= 0),
  price_max numeric(10, 2) check (price_max is null or price_max >= 0),
  currency text not null default 'SGD' check (currency ~ '^[A-Z]{3}$'),

  external_registration_url text check (external_registration_url is null
                                        or external_registration_url ~ '^https://[^\s]+$'),
  external_information_url text check (external_information_url is null
                                       or external_information_url ~ '^https://[^\s]+$'),

  eligibility_description text check (eligibility_description is null or char_length(eligibility_description) <= 500),
  minimum_age smallint check (minimum_age is null or minimum_age between 0 and 120),
  maximum_age smallint check (maximum_age is null or maximum_age between 0 and 120),

  commitment_type text check (commitment_type in ('one_off', 'recurring', 'ongoing', 'flexible')),
  commitment_description text check (commitment_description is null or char_length(commitment_description) <= 300),

  required_skills text[] not null default '{}' check (cardinality(required_skills) <= 20),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),

  image_path text check (image_path is null or char_length(image_path) <= 300),
  image_credit text check (image_credit is null or char_length(image_credit) <= 200),

  status text not null default 'pending'
    check (status in ('pending', 'published', 'rejected', 'cancelled', 'archived')),
  rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 500),
  source_type text not null check (source_type in ('organiser', 'admin', 'community', 'external')),
  source_url text check (source_url is null or source_url ~ '^https://[^\s]+$'),
  -- Marks real-looking demo content. Sample listings are always titled "SAMPLE · ...".
  is_sample boolean not null default false,

  verified_at timestamptz,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,

  constraint opportunities_time_order check (ends_at is null or starts_at is null or ends_at >= starts_at),
  constraint opportunities_registration_order check (registration_deadline is null
    or registration_opens_at is null or registration_deadline >= registration_opens_at),
  constraint opportunities_price_order check (price_max is null or price_min is null or price_max >= price_min),
  constraint opportunities_age_order check (maximum_age is null or minimum_age is null or maximum_age >= minimum_age),
  constraint opportunities_paid_needs_type check ((price_min is null and price_max is null) or price_type is not null),
  constraint opportunities_organiser_needs_org check (source_type <> 'organiser' or organisation_id is not null),
  constraint opportunities_external_needs_source check (source_type <> 'external' or source_url is not null),
  constraint opportunities_sample_titled check (not is_sample or title like 'SAMPLE · %'),
  constraint opportunities_tags_ok check (public.interest_keys_ok(tags))
);
create trigger opportunities_touch before update on public.opportunities
  for each row execute function public.touch_updated_at();

create index opportunities_feed_idx on public.opportunities (status, type, starts_at);
create index opportunities_deadline_idx on public.opportunities (registration_deadline)
  where status = 'published' and registration_deadline is not null;
create index opportunities_category_idx on public.opportunities (category) where status = 'published';
create index opportunities_org_idx on public.opportunities (organisation_id);
create index opportunities_created_by_idx on public.opportunities (created_by);
create index opportunities_tags_idx on public.opportunities using gin (tags);
create index opportunities_area_idx on public.opportunities (area) where status = 'published';

create table public.opportunity_occurrences (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz,
  note text check (note is null or char_length(note) <= 200),
  cancelled boolean not null default false,
  constraint occurrence_time_order check (ends_at is null or ends_at >= starts_at),
  unique (opportunity_id, starts_at)
);
create index opportunity_occurrences_start_idx on public.opportunity_occurrences (starts_at);

-- Who may see a listing: everyone once published (cancelled/archived stay visible so saved
-- items keep their history); the submitter, members of its organisation and admins always.
create or replace function public.can_see_opportunity(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from opportunities o
    where o.id = p_id
      and (o.status in ('published', 'cancelled', 'archived')
           or (auth.uid() is not null and o.created_by = auth.uid())
           or public.is_org_member(o.organisation_id)
           or public.is_admin()));
$$;

-- Write guard. Non-admins may submit and edit their own pending listings, but cannot publish,
-- verify, claim an organisation they do not belong to, or label a listing admin-curated.
-- Organisation members may cancel or archive their organisation's published listings.
create or replace function public.guard_opportunity_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  admin boolean := public.is_admin();
  member boolean := public.is_org_member(new.organisation_id);
begin
  -- No user: seed scripts, migrations and the service role. anon has no write grants, so
  -- every request from the app carries a user and goes through the checks below.
  if auth.uid() is null then
    return new;
  end if;
  if admin then
    if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
      new.published_at := now();
    end if;
    return new;
  end if;

  if new.source_type = 'admin' then
    raise exception 'only admins can add admin-curated listings' using errcode = '42501';
  end if;
  if new.source_type = 'organiser' and not member then
    raise exception 'only members of an organisation can list for it' using errcode = '42501';
  end if;
  if new.organisation_id is not null and not member then
    raise exception 'only members of an organisation can list for it' using errcode = '42501';
  end if;
  if new.is_sample then
    raise exception 'only admins can add sample listings' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.verified_at is not null or new.published_at is not null then
      raise exception 'new listings wait for review' using errcode = '42501';
    end if;
    new.created_by := auth.uid();
    new.rejection_reason := null;
    return new;
  end if;

  -- UPDATE by a non-admin.
  if new.verified_at is distinct from old.verified_at or new.published_at is distinct from old.published_at
     or new.created_by is distinct from old.created_by or new.rejection_reason is distinct from old.rejection_reason
     or new.is_sample is distinct from old.is_sample then
    raise exception 'that field is managed by the moderation team' using errcode = '42501';
  end if;
  if old.status = 'pending' then
    if new.status <> 'pending' then
      raise exception 'listings are published by the moderation team' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status = 'published' and new.status in ('cancelled', 'archived') and member
     and (new.title, new.description, new.starts_at, new.ends_at, new.external_registration_url)
         is not distinct from (old.title, old.description, old.starts_at, old.ends_at, old.external_registration_url) then
    return new;
  end if;
  raise exception 'published listings are edited through the moderation team' using errcode = '42501';
end;
$$;
create trigger opportunities_guard before insert or update on public.opportunities
  for each row execute function public.guard_opportunity_write();

-- Participation (spec section 9.2) -------------------------------------------------------------

create table public.opportunity_participation (
  user_id uuid not null references public.profiles on delete cascade,
  opportunity_id uuid not null references public.opportunities on delete cascade,
  state text not null check (state in ('saved', 'interested', 'link_opened', 'registered',
                                       'applied', 'accepted', 'completed')),
  reminders boolean not null default true,
  calendar_added boolean not null default false,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);
create index opportunity_participation_opp_idx on public.opportunity_participation (opportunity_id);
create trigger opportunity_participation_touch before update on public.opportunity_participation
  for each row execute function public.touch_updated_at();

create or replace function public.guard_participation_write()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is distinct from auth.uid() then
    raise exception 'you can only track your own activity' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' or new.opportunity_id <> old.opportunity_id then
    if not public.can_see_opportunity(new.opportunity_id) then
      raise exception 'listing not found' using errcode = 'P0002';
    end if;
  end if;
  return new;
end;
$$;
create trigger opportunity_participation_guard before insert or update on public.opportunity_participation
  for each row execute function public.guard_participation_write();

-- Called when someone taps "Register on the organiser's site". Moves them to link_opened only
-- if they had not yet registered or gone further; never records a registration.
create or replace function public.record_link_opened(p_opportunity uuid)
returns text language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not public.can_see_opportunity(p_opportunity) then
    raise exception 'listing not found' using errcode = 'P0002';
  end if;
  insert into opportunity_participation (user_id, opportunity_id, state)
  values (auth.uid(), p_opportunity, 'link_opened')
  on conflict (user_id, opportunity_id) do update set state = 'link_opened'
    where opportunity_participation.state in ('saved', 'interested');
  select state into st from opportunity_participation
  where user_id = auth.uid() and opportunity_id = p_opportunity;
  return st;
end;
$$;

-- RLS -----------------------------------------------------------------------------------------

alter table public.organisations enable row level security;
alter table public.organisation_members enable row level security;
alter table public.opportunity_categories enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_occurrences enable row level security;
alter table public.opportunity_participation enable row level security;

create policy organisations_select on public.organisations for select to anon, authenticated
  using (status = 'published' or created_by = auth.uid() or public.is_org_member(id) or public.is_admin());
create policy organisations_admin_write on public.organisations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy organisation_members_select on public.organisation_members for select to authenticated
  using (user_id = auth.uid() or public.is_org_member(organisation_id) or public.is_admin());
create policy organisation_members_admin_write on public.organisation_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy opportunity_categories_select on public.opportunity_categories for select to anon, authenticated
  using (true);
create policy opportunity_categories_admin_write on public.opportunity_categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy opportunities_select on public.opportunities for select to anon, authenticated
  using (status in ('published', 'cancelled', 'archived')
         or (auth.uid() is not null and created_by = auth.uid())
         or public.is_org_member(organisation_id)
         or public.is_admin());
create policy opportunities_insert on public.opportunities for insert to authenticated
  with check (true); -- the guard trigger decides what a non-admin may insert
create policy opportunities_update on public.opportunities for update to authenticated
  using (public.is_admin()
         or (created_by = auth.uid() and status = 'pending')
         or public.is_org_member(organisation_id))
  with check (true);
create policy opportunities_delete on public.opportunities for delete to authenticated
  using (public.is_admin() or (created_by = auth.uid() and status = 'pending'));

create policy opportunity_occurrences_select on public.opportunity_occurrences for select to anon, authenticated
  using (public.can_see_opportunity(opportunity_id));
create policy opportunity_occurrences_write on public.opportunity_occurrences for all to authenticated
  using (public.is_admin() or exists (select 1 from opportunities o where o.id = opportunity_id
         and ((o.created_by = auth.uid() and o.status = 'pending') or public.is_org_member(o.organisation_id))))
  with check (public.is_admin() or exists (select 1 from opportunities o where o.id = opportunity_id
         and ((o.created_by = auth.uid() and o.status = 'pending') or public.is_org_member(o.organisation_id))));

-- Strictly private: not friends, not organisers, not admins (spec 14: minimal data).
create policy opportunity_participation_own on public.opportunity_participation for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.organisations, public.organisation_members, public.opportunity_categories,
  public.opportunities, public.opportunity_occurrences, public.opportunity_participation from anon;
grant select on public.organisations, public.opportunity_categories, public.opportunities,
  public.opportunity_occurrences to anon;
grant select, insert, update, delete on public.organisations, public.organisation_members,
  public.opportunity_categories, public.opportunities, public.opportunity_occurrences,
  public.opportunity_participation to authenticated;

revoke execute on function public.guard_opportunity_write(), public.guard_participation_write()
  from public, anon, authenticated;
revoke execute on function public.record_link_opened(uuid) from public, anon;
grant execute on function public.record_link_opened(uuid) to authenticated;
grant execute on function public.can_see_opportunity(uuid), public.is_org_member(uuid, uuid)
  to anon, authenticated;

-- Data export (PDPA) gains listings activity ---------------------------------------------------

alter function public.export_my_data() rename to export_my_data_v3;
revoke execute on function public.export_my_data_v3() from public, anon, authenticated;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v3()
    || jsonb_build_object(
      'opportunity_activity', (select coalesce(jsonb_agg(jsonb_build_object(
          'listing', o.title, 'state', p.state, 'reminders', p.reminders,
          'calendar_added', p.calendar_added, 'note', p.note, 'updated_at', p.updated_at)
          order by p.updated_at), '[]')
        from opportunity_participation p join opportunities o on o.id = p.opportunity_id
        where p.user_id = auth.uid()),
      'submitted_listings', (select coalesce(jsonb_agg(jsonb_build_object(
          'title', title, 'status', status, 'created_at', created_at) order by created_at), '[]')
        from opportunities where created_by = auth.uid()),
      'organisation_roles', (select coalesce(jsonb_agg(jsonb_build_object(
          'organisation', g.name, 'role', m.role)), '[]')
        from organisation_members m join organisations g on g.id = m.organisation_id
        where m.user_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

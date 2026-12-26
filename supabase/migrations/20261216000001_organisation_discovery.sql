-- Organisation discovery (spec v2 sections 2.5, 5.5 and 6; ADR-039).
--
-- People can find opportunities by WHAT they are (the type grid) and by WHO is behind them.
-- One opportunity stays ONE row in opportunities; organisations attach to it through
-- opportunity_organisations, each link naming how the organisation is involved:
--
--   organiser     runs it                    partner       runs it with the organiser
--   supported_by  funds or backs it          promoted_by   tells its members about it
--   published_by  listed it on Hangoutz for someone else
--
-- opportunities.organisation_id stays what it was: the organisation account that manages the
-- listing (the permission anchor in RLS). A trigger mirrors it as that organisation's
-- 'organiser' link, so the two can never disagree and nothing is stored twice.
--
-- A link is shown publicly only once it is confirmed: by an admin, by the listing's own
-- organisation account (its organiser link), or by a verified organisation saying it is
-- involved itself. Anything else is a proposal, visible only to the people on either side and
-- to admins. "Confirmed link" and "verified organisation" are different things and the app
-- shows both. Sample organisations (dev seed and demo only) may show unconfirmed links to
-- sample listings, always labelled SAMPLE.
--
-- Community clubs are organisations of kind 'community_club' that sit in a URA planning area.
-- An area is not a club: several clubs can share one area.

-- 1. Planning areas (reference data, Master Plan 2019 names; see src/features/map/planningAreas.ts)

create table public.planning_areas (
  name text primary key check (char_length(name) between 2 and 60),
  region text not null check (region in ('Central', 'East', 'North', 'North-East', 'West'))
);
insert into public.planning_areas (name, region) values
  ('Ang Mo Kio', 'North-East'),
  ('Bedok', 'East'),
  ('Bishan', 'Central'),
  ('Boon Lay', 'West'),
  ('Bukit Batok', 'West'),
  ('Bukit Merah', 'Central'),
  ('Bukit Panjang', 'West'),
  ('Bukit Timah', 'Central'),
  ('Central Water Catchment', 'North'),
  ('Changi', 'East'),
  ('Changi Bay', 'East'),
  ('Choa Chu Kang', 'West'),
  ('Clementi', 'West'),
  ('Downtown Core', 'Central'),
  ('Geylang', 'Central'),
  ('Hougang', 'North-East'),
  ('Jurong East', 'West'),
  ('Jurong West', 'West'),
  ('Kallang', 'Central'),
  ('Lim Chu Kang', 'North'),
  ('Mandai', 'North'),
  ('Marina East', 'Central'),
  ('Marina South', 'Central'),
  ('Marine Parade', 'Central'),
  ('Museum', 'Central'),
  ('Newton', 'Central'),
  ('North-Eastern Islands', 'North-East'),
  ('Novena', 'Central'),
  ('Orchard', 'Central'),
  ('Outram', 'Central'),
  ('Pasir Ris', 'East'),
  ('Paya Lebar', 'East'),
  ('Pioneer', 'West'),
  ('Punggol', 'North-East'),
  ('Queenstown', 'Central'),
  ('River Valley', 'Central'),
  ('Rochor', 'Central'),
  ('Seletar', 'North-East'),
  ('Sembawang', 'North'),
  ('Sengkang', 'North-East'),
  ('Serangoon', 'North-East'),
  ('Simpang', 'North'),
  ('Singapore River', 'Central'),
  ('Southern Islands', 'Central'),
  ('Straits View', 'Central'),
  ('Sungei Kadut', 'North'),
  ('Tampines', 'East'),
  ('Tanglin', 'Central'),
  ('Tengah', 'West'),
  ('Toa Payoh', 'Central'),
  ('Tuas', 'West'),
  ('Western Islands', 'West'),
  ('Western Water Catchment', 'West'),
  ('Woodlands', 'North'),
  ('Yishun', 'North');

alter table public.planning_areas enable row level security;
create policy planning_areas_select on public.planning_areas for select to anon, authenticated using (true);
revoke all on public.planning_areas from anon, authenticated;
grant select on public.planning_areas to anon, authenticated;

-- 2. Organisations: community clubs, visual identity, directory order, samples -----------------

alter table public.organisations drop constraint organisations_kind_check;
alter table public.organisations add constraint organisations_kind_check
  check (kind in ('community_group', 'nonprofit', 'school', 'government', 'company',
                  'interest_group', 'community_club', 'other'));
alter table public.organisations
  add column planning_area text references public.planning_areas (name) on update cascade,
  -- A path in the listing-images bucket, uploaded by an admin with the organisation's permission.
  add column logo_path text check (logo_path is null or logo_path ~ '^[A-Za-z0-9/_.-]{1,200}$'),
  -- Lower comes first in Explore's directory; null means alphabetical after the ranked ones.
  add column featured_rank smallint check (featured_rank is null or featured_rank between 1 and 100),
  add column is_sample boolean not null default false,
  add constraint organisations_club_has_area check (kind <> 'community_club' or planning_area is not null),
  add constraint organisations_sample_named check (not is_sample or name like 'SAMPLE · %'),
  add constraint organisations_sample_unverified check (not is_sample or verified_at is null);
create index organisations_directory_idx on public.organisations (kind, planning_area) where status = 'published';

-- Who registered or verified an organisation is not public (ADR-035 spirit); admins read it
-- through functions. Everything else on a published organisation is.
revoke select on public.organisations from anon, authenticated;
grant select (id, slug, name, kind, description, website_url, area, planning_area, logo_path,
              featured_rank, is_sample, status, verified_at, created_at, updated_at)
  on public.organisations to anon, authenticated;

-- 3. Organisation-to-opportunity links -----------------------------------------------------------

create table public.opportunity_organisations (
  opportunity_id uuid not null references public.opportunities on delete cascade,
  organisation_id uuid not null references public.organisations on delete cascade,
  relation text not null check (relation in ('organiser', 'partner', 'supported_by', 'promoted_by', 'published_by')),
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles on delete set null,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  primary key (opportunity_id, organisation_id, relation)
);
create index opportunity_organisations_org_idx on public.opportunity_organisations (organisation_id, relation);

/** Whether the caller may see a link: confirmed and public, sample, or theirs to manage. */
create or replace function public.org_link_visible(p_opp uuid, p_org uuid, p_confirmed timestamptz)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
      select 1 from organisations g join opportunities o on o.id = p_opp
      where g.id = p_org and g.status = 'published'
        and o.status in ('published', 'cancelled', 'archived')
        and (p_confirmed is not null or (g.is_sample and o.is_sample)))
    or public.is_org_member(p_org)
    or public.is_org_member((select organisation_id from opportunities where id = p_opp))
    or public.is_admin();
$$;
revoke execute on function public.org_link_visible(uuid, uuid, timestamptz) from public;
grant execute on function public.org_link_visible(uuid, uuid, timestamptz) to anon, authenticated;

alter table public.opportunity_organisations enable row level security;
create policy opportunity_organisations_select on public.opportunity_organisations for select to anon, authenticated
  using (public.org_link_visible(opportunity_id, organisation_id, confirmed_at));
-- No write policies: links change only through the functions below.
revoke all on public.opportunity_organisations from anon, authenticated;
grant select (opportunity_id, organisation_id, relation, confirmed_at, created_at)
  on public.opportunity_organisations to anon, authenticated;

/** Keeps the managing organisation's 'organiser' link in step with opportunities.organisation_id. */
create or replace function public.sync_organiser_link()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.organisation_id is not null
     and old.organisation_id is distinct from new.organisation_id then
    delete from opportunity_organisations
    where opportunity_id = new.id and organisation_id = old.organisation_id and relation = 'organiser';
  end if;
  if new.organisation_id is not null
     and (tg_op = 'INSERT' or old.organisation_id is distinct from new.organisation_id) then
    -- Confirmed: the organisation's own account manages the listing, and moderation publishes it.
    insert into opportunity_organisations (opportunity_id, organisation_id, relation, confirmed_at, created_by)
    values (new.id, new.organisation_id, 'organiser', now(), auth.uid())
    on conflict (opportunity_id, organisation_id, relation)
      do update set confirmed_at = coalesce(opportunity_organisations.confirmed_at, now());
  end if;
  return null;
end;
$$;
revoke execute on function public.sync_organiser_link() from public, anon, authenticated;
create trigger opportunities_sync_organiser after insert or update of organisation_id on public.opportunities
  for each row execute function public.sync_organiser_link();

insert into public.opportunity_organisations (opportunity_id, organisation_id, relation, confirmed_at)
select id, organisation_id, 'organiser', now() from public.opportunities where organisation_id is not null
on conflict do nothing;

/**
 * Attach an organisation to a listing. Allowed for admins, members of the organisation (it says
 * it is involved), and the listing's side (its organisation's members or its submitter, who
 * propose). Confirmed straight away only when an admin does it, or a verified organisation
 * names itself in a role other than organiser. Returns 'confirmed' or 'proposed'.
 */
create or replace function public.link_listing_organisation(p_listing uuid, p_org uuid, p_relation text)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  adm boolean := public.is_admin();
  o opportunities;
  g organisations;
  own boolean;
  ok boolean;
  result timestamptz;
begin
  if uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_relation is null or p_relation not in ('organiser', 'partner', 'supported_by', 'promoted_by', 'published_by') then
    raise exception 'unknown relation' using errcode = '22023';
  end if;
  select * into o from opportunities where id = p_listing;
  select * into g from organisations where id = p_org;
  if o.id is null or g.id is null then
    raise exception 'listing or organisation not found' using errcode = 'P0002';
  end if;
  own := public.is_org_member(p_org, uid);
  if not (adm or own or public.is_org_member(o.organisation_id, uid) or o.created_by = uid) then
    raise exception 'only the people involved can link an organisation' using errcode = '42501';
  end if;
  if o.status = 'rejected' then
    raise exception 'a rejected listing cannot be linked' using errcode = '22023';
  end if;
  if g.status <> 'published' then
    raise exception 'only published organisations can be linked' using errcode = '22023';
  end if;
  if not adm and (select count(*) from opportunity_organisations
                  where created_by = uid and created_at > now() - interval '1 day') >= 30 then
    raise exception 'too many links today' using errcode = '54000';
  end if;
  ok := adm or (own and g.verified_at is not null and p_relation <> 'organiser');
  insert into opportunity_organisations (opportunity_id, organisation_id, relation, confirmed_at, confirmed_by, created_by)
  values (p_listing, p_org, p_relation, case when ok then now() end, case when ok then uid end, uid)
  on conflict (opportunity_id, organisation_id, relation) do update
    set confirmed_at = coalesce(opportunity_organisations.confirmed_at, excluded.confirmed_at),
        confirmed_by = coalesce(opportunity_organisations.confirmed_by, excluded.confirmed_by)
  returning confirmed_at into result;
  return case when result is null then 'proposed' else 'confirmed' end;
end;
$$;
revoke execute on function public.link_listing_organisation(uuid, uuid, text) from public, anon;
grant execute on function public.link_listing_organisation(uuid, uuid, text) to authenticated;

/**
 * Confirm (or, admins only, withdraw confirmation of) a link. A verified organisation may
 * confirm a proposal naming it, except as organiser, which only admins confirm.
 */
create or replace function public.confirm_listing_link(p_listing uuid, p_org uuid, p_relation text,
                                                       p_confirmed boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare
  adm boolean := public.is_admin();
begin
  if not adm and not (p_confirmed and p_relation <> 'organiser' and public.is_org_member(p_org)
                      and exists (select 1 from organisations where id = p_org and verified_at is not null)) then
    raise exception 'only admins or the verified organisation can confirm this' using errcode = '42501';
  end if;
  if not p_confirmed and exists (select 1 from opportunities where id = p_listing and organisation_id = p_org)
     and p_relation = 'organiser' then
    raise exception 'change the listing''s organisation instead' using errcode = '22023';
  end if;
  update opportunity_organisations
  set confirmed_at = case when p_confirmed then coalesce(confirmed_at, now()) end,
      confirmed_by = case when p_confirmed then coalesce(confirmed_by, auth.uid()) end
  where opportunity_id = p_listing and organisation_id = p_org and relation = p_relation;
  if not found then
    raise exception 'link not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.confirm_listing_link(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.confirm_listing_link(uuid, uuid, text, boolean) to authenticated;

/**
 * Remove a link. Admins and the linked organisation can always; the listing's side can withdraw
 * its own unconfirmed proposals. The managing organisation's organiser link follows
 * opportunities.organisation_id and cannot be removed on its own.
 */
create or replace function public.unlink_listing_organisation(p_listing uuid, p_org uuid, p_relation text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  o opportunities;
  l opportunity_organisations;
begin
  select * into o from opportunities where id = p_listing;
  select * into l from opportunity_organisations
  where opportunity_id = p_listing and organisation_id = p_org and relation = p_relation;
  if l.opportunity_id is null then
    raise exception 'link not found' using errcode = 'P0002';
  end if;
  if p_relation = 'organiser' and o.organisation_id = p_org then
    raise exception 'change the listing''s organisation instead' using errcode = '22023';
  end if;
  if not (public.is_admin() or public.is_org_member(p_org, uid)
          or (l.confirmed_at is null and (public.is_org_member(o.organisation_id, uid) or o.created_by = uid))) then
    raise exception 'only the people involved can remove this link' using errcode = '42501';
  end if;
  delete from opportunity_organisations
  where opportunity_id = p_listing and organisation_id = p_org and relation = p_relation;
end;
$$;
revoke execute on function public.unlink_listing_organisation(uuid, uuid, text) from public, anon;
grant execute on function public.unlink_listing_organisation(uuid, uuid, text) to authenticated;

-- 4. The directory -----------------------------------------------------------------------------

/**
 * Every published organisation with the number of its listings open now: published, not over
 * (listing_is_over, the same rule as nightly expiry) and linked by a publicly visible link.
 * Counts come from real rows only. Works signed out.
 */
create or replace function public.organisation_directory()
returns table (id uuid, slug text, name text, kind text, description text, website_url text, area text,
               planning_area text, region text, logo_path text, featured_rank smallint,
               verified boolean, is_sample boolean, open_count int)
language sql stable security definer set search_path = public as $$
  select g.id, g.slug, g.name, g.kind, g.description, g.website_url, g.area, g.planning_area, pa.region,
         g.logo_path, g.featured_rank, g.verified_at is not null, g.is_sample,
         (select count(distinct o.id)::int
          from opportunity_organisations l join opportunities o on o.id = l.opportunity_id
          where l.organisation_id = g.id and o.status = 'published' and not public.listing_is_over(o)
            and (l.confirmed_at is not null or (g.is_sample and o.is_sample)))
  from organisations g left join planning_areas pa on pa.name = g.planning_area
  where g.status = 'published'
  order by g.featured_rank nulls last, g.name;
$$;
revoke execute on function public.organisation_directory() from public;
grant execute on function public.organisation_directory() to anon, authenticated;

-- 5. Registering: community clubs are added by admins (and claimed later), not self-registered --

create or replace function public.request_organisation(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  org uuid;
  nm text := btrim(coalesce(p->>'name', ''));
  base text;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p->>'kind' = 'community_club' then
    raise exception 'community clubs are added by the Hangoutz team; ask to join yours instead' using errcode = '22023';
  end if;
  if (select count(*) from organisations where created_by = auth.uid() and status = 'pending') >= 3 then
    raise exception 'you have 3 organisations waiting for review' using errcode = '54000';
  end if;
  if exists (select 1 from organisations where lower(name) = lower(nm) and status <> 'rejected') then
    raise exception 'an organisation with that name is already registered' using errcode = '23505';
  end if;
  base := left(trim(both '-' from regexp_replace(lower(nm), '[^a-z0-9]+', '-', 'g')), 60);
  insert into organisations (slug, name, kind, description, website_url, area, created_by)
  values (coalesce(nullif(base, ''), 'organisation') || '-' || substr(md5(random()::text), 1, 6),
          nm, p->>'kind', nullif(btrim(coalesce(p->>'description', '')), ''),
          nullif(btrim(coalesce(p->>'websiteUrl', '')), ''), nullif(btrim(coalesce(p->>'area', '')), ''),
          auth.uid())
  returning id into org;
  insert into organisation_members (organisation_id, user_id, role) values (org, auth.uid(), 'owner');
  return org;
end;
$$;
revoke execute on function public.request_organisation(jsonb) from public, anon;
grant execute on function public.request_organisation(jsonb) to authenticated;

-- 6. Data export gains the links a person proposed ------------------------------------------------

alter function public.export_my_data() rename to export_my_data_v7;
revoke execute on function public.export_my_data_v7() from public, anon, authenticated;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v7()
    || jsonb_build_object(
      'organisation_links', (select coalesce(jsonb_agg(jsonb_build_object(
          'listing', o.title, 'organisation', g.name, 'relation', l.relation,
          'confirmed', l.confirmed_at is not null, 'created_at', l.created_at) order by l.created_at), '[]')
        from opportunity_organisations l
        join opportunities o on o.id = l.opportunity_id
        join organisations g on g.id = l.organisation_id
        where l.created_by = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

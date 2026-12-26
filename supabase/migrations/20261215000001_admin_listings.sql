-- Organiser and admin infrastructure (spec v2 Phase 7, sections 7.4, 8.3, 8.4; ADR-038).
--
--   * Listing reports: anyone signed in can report a listing (wrong, expired, cancelled,
--     inappropriate, scam, duplicate). Only admins read them, and never who sent them.
--   * Moderation in one audited function: publish (which also stamps verified_at), reject with a
--     reason, cancel, archive, restore, mark checked. Admins read rejection reasons through
--     admin_listing(s), because the column grants of 20261213000001 hide them from the API.
--   * Expiry: expire_listings() archives published listings whose dates are clearly over
--     (never projects, places or communities, and never anything with a future date). Archived
--     listings stay readable so saved items keep their history; nothing is deleted.
--   * Organisations: people can ask to register one (pending, they become its owner); admins
--     publish, verify, un-verify or reject it and manage members by username.
--   * Listing images: a public bucket that only admins write. Our own or licensed images only.

-- 1. Listing reports ------------------------------------------------------------------------------

create table public.listing_reports (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities on delete cascade,
  reporter_id uuid references public.profiles on delete set null,
  reason text not null check (reason in ('wrong_info', 'expired', 'cancelled', 'inappropriate',
                                         'scam', 'duplicate', 'other')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles on delete set null,
  resolution text check (resolution is null or char_length(resolution) <= 500)
);
create index listing_reports_open_idx on public.listing_reports (created_at) where resolved_at is null;
create index listing_reports_opportunity_idx on public.listing_reports (opportunity_id);
create index listing_reports_reporter_idx on public.listing_reports (reporter_id);
-- One open report per person per listing.
create unique index listing_reports_one_open on public.listing_reports (opportunity_id, reporter_id)
  where resolved_at is null;

alter table public.listing_reports enable row level security;
-- Admins read; nobody writes through the API (functions below).
create policy listing_reports_admin_select on public.listing_reports for select to authenticated
  using (public.is_admin());
revoke all on public.listing_reports from anon, authenticated;
grant select (id, opportunity_id, reason, note, created_at, resolved_at, resolution)
  on public.listing_reports to authenticated;

create or replace function public.report_listing(p_opportunity uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'sign in to report a listing' using errcode = '42501';
  end if;
  if not public.can_see_opportunity(p_opportunity) then
    raise exception 'listing not found' using errcode = 'P0002';
  end if;
  if p_reason is null or p_reason not in ('wrong_info', 'expired', 'cancelled', 'inappropriate',
                                          'scam', 'duplicate', 'other') then
    raise exception 'pick a reason' using errcode = '22023';
  end if;
  if (select count(*) from listing_reports
      where reporter_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'that is 20 reports today; try again tomorrow' using errcode = '54000';
  end if;
  insert into listing_reports (opportunity_id, reporter_id, reason, note)
  values (p_opportunity, auth.uid(), p_reason, nullif(btrim(coalesce(p_note, '')), ''));
exception when unique_violation then
  raise exception 'you already reported this listing; we will look at it' using errcode = '23505';
end;
$$;
revoke execute on function public.report_listing(uuid, text, text) from public, anon;
grant execute on function public.report_listing(uuid, text, text) to authenticated;

-- 2. Moderation -----------------------------------------------------------------------------------

create or replace function public.require_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.require_admin() from public, anon, authenticated;

-- Every listing column an admin may see. created_by stays out: who sent a community listing is
-- not needed to judge it (ADR-035), and reports never name their sender either.
create or replace function public.admin_listing_json(o public.opportunities)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(o) - 'created_by'
    || jsonb_build_object(
      'open_reports', (select count(*) from listing_reports r
                       where r.opportunity_id = o.id and r.resolved_at is null),
      'organisation_name', (select g.name from organisations g where g.id = o.organisation_id),
      'organisation_verified', (select g.verified_at is not null from organisations g
                                where g.id = o.organisation_id));
$$;
revoke execute on function public.admin_listing_json(public.opportunities) from public, anon, authenticated;

create or replace function public.admin_listings(p_status text default null, p_limit int default 1000)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return (select coalesce(jsonb_agg(public.admin_listing_json(o) order by o.updated_at desc), '[]')
          from (select * from opportunities
                where p_status is null or status = p_status
                order by updated_at desc
                limit least(greatest(coalesce(p_limit, 1000), 1), 5000)) o);
end;
$$;
revoke execute on function public.admin_listings(text, int) from public, anon;
grant execute on function public.admin_listings(text, int) to authenticated;

create or replace function public.admin_listing(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return (select public.admin_listing_json(o) from opportunities o where o.id = p_id);
end;
$$;
revoke execute on function public.admin_listing(uuid) from public, anon;
grant execute on function public.admin_listing(uuid) to authenticated;

/**
 * The one way listings change state from the dashboard:
 *   publish  pending/rejected -> published, stamps verified_at (someone checked it just now)
 *   reject   pending -> rejected, with a reason the submitter sees in "Your submissions"
 *   cancel   published -> cancelled (stays visible as cancelled, so saved items explain it)
 *   archive  published/cancelled -> archived
 *   restore  cancelled/archived -> published; rejected -> pending
 *   checked  published: details re-checked today (verified_at = now())
 */
create or replace function public.moderate_listing(p_id uuid, p_action text, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  cur text;
  next_status text;
  reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.require_admin();
  select status into cur from opportunities where id = p_id for update;
  if cur is null then
    raise exception 'listing not found' using errcode = 'P0002';
  end if;
  next_status := case
    when p_action = 'publish' and cur in ('pending', 'rejected') then 'published'
    when p_action = 'reject' and cur = 'pending' then 'rejected'
    when p_action = 'cancel' and cur = 'published' then 'cancelled'
    when p_action = 'archive' and cur in ('published', 'cancelled') then 'archived'
    when p_action = 'restore' and cur in ('cancelled', 'archived') then 'published'
    when p_action = 'restore' and cur = 'rejected' then 'pending'
    when p_action = 'checked' and cur = 'published' then 'published'
  end;
  if next_status is null then
    raise exception 'cannot % a % listing', p_action, cur using errcode = '22023';
  end if;
  if p_action = 'reject' and (reason is null or char_length(reason) < 3) then
    raise exception 'say why, so the person who sent it can fix it' using errcode = '22023';
  end if;
  if reason is not null and char_length(reason) > 500 then
    raise exception 'keep the reason under 500 characters' using errcode = '22023';
  end if;

  update opportunities set
    status = next_status,
    rejection_reason = case when p_action = 'reject' then reason
                            when next_status in ('published', 'pending') then null
                            else rejection_reason end,
    verified_at = case when p_action in ('publish', 'checked') then now() else verified_at end
  where id = p_id;
  return next_status;
end;
$$;
revoke execute on function public.moderate_listing(uuid, text, text) from public, anon;
grant execute on function public.moderate_listing(uuid, text, text) to authenticated;

/** Closes a report, optionally acting on its listing in the same step. */
create or replace function public.resolve_listing_report(p_report uuid, p_action text default 'none',
                                                         p_resolution text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  listing uuid;
begin
  perform public.require_admin();
  select opportunity_id into listing from listing_reports where id = p_report and resolved_at is null;
  if listing is null then
    raise exception 'report not found or already closed' using errcode = 'P0002';
  end if;
  if coalesce(p_action, 'none') <> 'none' then
    if p_action not in ('cancel', 'archive', 'reject') then
      raise exception 'unknown action' using errcode = '22023';
    end if;
    perform public.moderate_listing(listing, p_action, coalesce(p_resolution, 'Removed after a report'));
  end if;
  update listing_reports set resolved_at = now(), resolved_by = auth.uid(),
    resolution = nullif(btrim(coalesce(p_resolution, '')), '')
  where id = p_report;
end;
$$;
revoke execute on function public.resolve_listing_report(uuid, text, text) from public, anon;
grant execute on function public.resolve_listing_report(uuid, text, text) to authenticated;

-- 3. Expiry and freshness (spec 8.3, 8.4) ----------------------------------------------------------

-- Mirrors shouldArchive() in packages/shared/src/admin.ts; a test in each keeps them aligned.
create or replace function public.listing_is_over(o public.opportunities, p_now timestamptz default now())
returns boolean language sql stable security definer set search_path = public as $$
  select o.status = 'published'
    and o.type not in ('project', 'community', 'place')
    and not exists (select 1 from opportunity_occurrences x
                    where x.opportunity_id = o.id and not x.cancelled
                      and coalesce(x.ends_at, x.starts_at) >= p_now - interval '1 day')
    and (
      coalesce(o.ends_at, o.starts_at) < p_now - interval '1 day'
      or (o.starts_at is null and o.ends_at is null
          and o.registration_deadline < p_now - interval '30 days'));
$$;
revoke execute on function public.listing_is_over(public.opportunities, timestamptz) from public, anon, authenticated;

create or replace function public.expire_listings()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  -- Runs from pg_cron with no user, or by an admin from the dashboard.
  if auth.uid() is not null then
    perform public.require_admin();
  end if;
  update opportunities o set status = 'archived'
  where public.listing_is_over(o);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.expire_listings() from public, anon;
grant execute on function public.expire_listings() to authenticated;

create or replace function public.admin_listing_stats(p_stale_days int default 90)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'pending', (select count(*) from opportunities where status = 'pending'),
    'published', (select count(*) from opportunities where status = 'published'),
    'open_reports', (select count(*) from listing_reports where resolved_at is null),
    'stale', (select count(*) from opportunities
              where status = 'published' and not is_sample
                and (verified_at is null or verified_at < now() - make_interval(days => p_stale_days))),
    'over', (select count(*) from opportunities o where public.listing_is_over(o)),
    'pending_organisations', (select count(*) from organisations where status = 'pending'));
end;
$$;
revoke execute on function public.admin_listing_stats(int) from public, anon;
grant execute on function public.admin_listing_stats(int) to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- 03:41 Singapore time, daily.
    perform cron.schedule('expire-listings', '41 19 * * *', 'select public.expire_listings()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end;
$$;

-- 4. Organisations ---------------------------------------------------------------------------------

/** Ask to register an organisation. It stays pending (invisible to others) until an admin
 *  publishes it; the asker becomes its owner and can list for it, still through review. */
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

/** The organisations I belong to, whatever their state. */
create or replace function public.my_organisations()
returns table (id uuid, slug text, name text, kind text, status text, verified boolean, role text)
language sql stable security definer set search_path = public as $$
  select g.id, g.slug, g.name, g.kind, g.status, g.verified_at is not null, m.role
  from organisation_members m join organisations g on g.id = m.organisation_id
  where m.user_id = auth.uid()
  order by g.name;
$$;
revoke execute on function public.my_organisations() from public, anon;
grant execute on function public.my_organisations() to authenticated;

/**
 * publish, verify (publishes too), unverify, reject. Verification means an admin confirmed the
 * people running the account really run the organisation (spec 14.15); the dashboard says how.
 */
create or replace function public.admin_set_organisation(p_org uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if not exists (select 1 from organisations where id = p_org) then
    raise exception 'organisation not found' using errcode = 'P0002';
  end if;
  if p_action = 'publish' then
    update organisations set status = 'published' where id = p_org;
  elsif p_action = 'verify' then
    update organisations set status = 'published', verified_at = now(), verified_by = auth.uid()
    where id = p_org;
  elsif p_action = 'unverify' then
    update organisations set verified_at = null, verified_by = null where id = p_org;
  elsif p_action = 'reject' then
    update organisations set status = 'rejected', verified_at = null, verified_by = null where id = p_org;
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.admin_set_organisation(uuid, text) from public, anon;
grant execute on function public.admin_set_organisation(uuid, text) to authenticated;

create or replace function public.admin_organisation_members(p_org uuid)
returns table (user_id uuid, username text, display_name text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query
    select m.user_id, p.username::text, p.display_name, m.role, m.created_at
    from organisation_members m join profiles p on p.id = m.user_id
    where m.organisation_id = p_org
    order by m.created_at;
end;
$$;
revoke execute on function public.admin_organisation_members(uuid) from public, anon;
grant execute on function public.admin_organisation_members(uuid) to authenticated;

create or replace function public.admin_add_organisation_member(p_org uuid, p_username text, p_role text default 'editor')
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  perform public.require_admin();
  if p_role not in ('owner', 'editor') then
    raise exception 'role is owner or editor' using errcode = '22023';
  end if;
  select id into uid from profiles where username = lower(btrim(p_username));
  if uid is null then
    raise exception 'no one has that username' using errcode = 'P0002';
  end if;
  insert into organisation_members (organisation_id, user_id, role) values (p_org, uid, p_role)
  on conflict (organisation_id, user_id) do update set role = excluded.role;
end;
$$;
revoke execute on function public.admin_add_organisation_member(uuid, text, text) from public, anon;
grant execute on function public.admin_add_organisation_member(uuid, text, text) to authenticated;

-- 5. Listing images --------------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('listing-images', 'listing-images', true, 5242880,
            array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    execute $p$
      create policy listing_images_admin_insert on storage.objects for insert to authenticated
        with check (bucket_id = 'listing-images' and public.is_admin())
    $p$;
    execute $p$
      create policy listing_images_admin_update on storage.objects for update to authenticated
        using (bucket_id = 'listing-images' and public.is_admin())
    $p$;
    execute $p$
      create policy listing_images_admin_delete on storage.objects for delete to authenticated
        using (bucket_id = 'listing-images' and public.is_admin())
    $p$;
  end if;
end;
$$;

-- 6. Data export (PDPA) gains reports and organisations ---------------------------------------------
alter function public.export_my_data() rename to export_my_data_v6;
revoke execute on function public.export_my_data_v6() from public, anon, authenticated;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v6()
    || jsonb_build_object(
      'listing_reports', (select coalesce(jsonb_agg(jsonb_build_object(
          'listing', o.title, 'reason', r.reason, 'note', r.note, 'created_at', r.created_at,
          'resolved_at', r.resolved_at) order by r.created_at), '[]')
        from listing_reports r join opportunities o on o.id = r.opportunity_id
        where r.reporter_id = auth.uid()),
      'organisations', (select coalesce(jsonb_agg(jsonb_build_object(
          'name', g.name, 'role', m.role, 'status', g.status) order by g.name), '[]')
        from organisation_members m join organisations g on g.id = m.organisation_id
        where m.user_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

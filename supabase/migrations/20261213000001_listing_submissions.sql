-- Community listing submissions (spec 8.1, 8.2; founder request 2026-12-08: "add workshops etc").
--
-- Anyone signed in could already insert a pending listing (guard_opportunity_write). This adds:
--   * Who submitted a listing is private. created_by and rejection_reason are no longer readable
--     through the API (column grants); the submitter reads their own through my_submissions().
--     Before this, anyone could read the profile id of whoever submitted a published listing.
--   * A rate limit: at most 5 pending submissions at once and 10 a day per person (spec 14.11).
--   * Occurrence editing goes through a security-definer helper, because the old policy read
--     opportunities.created_by as the caller, which the column grants now forbid.

-- 1. Column grants ------------------------------------------------------------------------------
revoke select on public.opportunities from anon, authenticated;
grant select (
  id, title, slug, type, category, description, organisation_id, organiser_name, place_id,
  location_name, address, area, postal_code, lat, lng, nearest_mrt, is_online,
  starts_at, ends_at, registration_opens_at, registration_deadline,
  price_type, price_min, price_max, currency,
  external_registration_url, external_information_url,
  eligibility_description, minimum_age, maximum_age, commitment_type, commitment_description,
  required_skills, tags, image_path, image_credit, status, source_type, source_url, is_sample,
  verified_at, created_at, updated_at, published_at
) on public.opportunities to anon, authenticated;

-- 2. Editing a listing's extra dates ------------------------------------------------------------
create or replace function public.can_edit_opportunity(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    public.is_admin()
    or exists (select 1 from opportunities o where o.id = p_id
               and ((o.created_by = auth.uid() and o.status = 'pending')
                    or public.is_org_member(o.organisation_id))));
$$;
revoke execute on function public.can_edit_opportunity(uuid) from public, anon;
grant execute on function public.can_edit_opportunity(uuid) to authenticated;

drop policy opportunity_occurrences_write on public.opportunity_occurrences;
create policy opportunity_occurrences_write on public.opportunity_occurrences for all to authenticated
  using (public.can_edit_opportunity(opportunity_id))
  with check (public.can_edit_opportunity(opportunity_id));

-- 3. Rate limit ---------------------------------------------------------------------------------
create or replace function public.limit_listing_submissions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if (select count(*) from opportunities where created_by = auth.uid() and status = 'pending') >= 5 then
    raise exception 'you have 5 listings waiting for review; wait for those first'
      using errcode = '54000';
  end if;
  if (select count(*) from opportunities
      where created_by = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'that is 10 listings today; try again tomorrow' using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke execute on function public.limit_listing_submissions() from public, anon, authenticated;
create trigger opportunities_submission_limit before insert on public.opportunities
  for each row execute function public.limit_listing_submissions();

-- 4. Your own submissions -----------------------------------------------------------------------
create or replace function public.my_submissions()
returns table (id uuid, title text, type text, status text, rejection_reason text,
               created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.id, o.title, o.type, o.status, o.rejection_reason, o.created_at, o.updated_at
  from opportunities o
  where auth.uid() is not null and o.created_by = auth.uid()
  order by o.created_at desc
  limit 200;
$$;
revoke execute on function public.my_submissions() from public, anon;
grant execute on function public.my_submissions() to authenticated;

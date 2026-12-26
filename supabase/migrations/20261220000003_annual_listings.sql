-- Yearly festivals (listings tagged 'annual') carry the dates of their next edition when we know
-- them. They are never archived: when an edition is over, expire_listings() clears its dates and
-- source so the listing reads "Dates to be confirmed" until an admin adds the next edition.

create or replace function public.listing_is_over(o public.opportunities, p_now timestamptz default now())
returns boolean language sql stable security definer set search_path = public as $$
  select o.status = 'published'
    and o.type not in ('project', 'community', 'place')
    and not ('annual' = any(o.tags))
    and not exists (select 1 from opportunity_occurrences x
                    where x.opportunity_id = o.id and not x.cancelled
                      and coalesce(x.ends_at, x.starts_at) >= p_now - interval '1 day')
    and (
      coalesce(o.ends_at, o.starts_at) < p_now - interval '1 day'
      or (o.starts_at is null and o.ends_at is null
          and o.registration_deadline < p_now - interval '30 days'));
$$;
revoke execute on function public.listing_is_over(public.opportunities, timestamptz) from public, anon, authenticated;
grant execute on function public.listing_is_over(public.opportunities, timestamptz) to service_role;

create or replace function public.annual_edition_over(o public.opportunities, p_now timestamptz default now())
returns boolean language sql stable security definer set search_path = public as $$
  select 'annual' = any(o.tags)
    and coalesce(o.ends_at, o.starts_at) < p_now - interval '1 day';
$$;
revoke execute on function public.annual_edition_over(public.opportunities, timestamptz) from public, anon, authenticated;
grant execute on function public.annual_edition_over(public.opportunities, timestamptz) to service_role;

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

  update opportunities o
  set starts_at = null, ends_at = null, source_url = null,
      description = 'Held every year in Singapore, usually at the place shown. Dates change from year to year, so check the organiser for this year’s details before you make plans.'
  where public.annual_edition_over(o);
  return n;
end;
$$;
revoke execute on function public.expire_listings() from public, anon;
grant execute on function public.expire_listings() to authenticated, service_role;

-- Adults-only places (ADR-043). Bars and similar venues are visible only to signed-in users whose
-- birth year makes them definitely 18 or over (age band 'adult'), and to admins. Anonymous
-- visitors and users who have not given a birth year do not see them.
alter table public.places add column adults_only boolean not null default false;

create or replace function public.can_see_adult_places()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.age_band_of(auth.uid()) = 'adult', false);
$$;
revoke execute on function public.can_see_adult_places() from public;
grant execute on function public.can_see_adult_places() to anon, authenticated, service_role;

drop policy places_select on public.places;
create policy places_select on public.places for select to anon, authenticated
  using ((status = 'active' and (not adults_only or public.can_see_adult_places()))
         or public.is_admin());

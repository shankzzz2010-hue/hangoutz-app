-- Round 3: free-time interests and birth year (for age-banded meeting of new people).
--
-- Interests are on profiles: the people who can see your profile can see them (friends, and
-- people at the same event through security-definer RPCs). Birth year is in its own table
-- that only you can read: other people only ever learn your age band, never the year.

alter table public.profiles
  add column interests text[] not null default '{}';

create or replace function public.interest_keys_ok(keys text[])
returns boolean language sql immutable as $$
  select cardinality(keys) <= 15
     and coalesce((select bool_and(k ~ '^[a-z_]{2,30}$') from unnest(keys) k), true)
     and cardinality(keys) = (select count(distinct k) from unnest(keys) k);
$$;

alter table public.profiles
  add constraint profiles_interests_ok check (public.interest_keys_ok(interests));

grant update (interests) on public.profiles to authenticated;

create table public.profile_private (
  user_id uuid primary key references public.profiles on delete cascade,
  birth_year smallint not null,
  created_at timestamptz not null default now()
);
alter table public.profile_private enable row level security;
create policy profile_private_select on public.profile_private for select to authenticated
  using (user_id = auth.uid());
-- No insert/update/delete policies: written only by set_my_birth_year below.
revoke insert, update, delete on public.profile_private from anon, authenticated;

-- 'teen' (13-17) or 'adult'. With only a year, anyone who could still be 17 is a teen, so a
-- possibly-underage user is never placed among adults. Null = not given yet.
create or replace function public.age_band_of(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select case when extract(year from now())::int - birth_year >= 19 then 'adult' else 'teen' end
  from profile_private where user_id = p_user;
$$;
revoke execute on function public.age_band_of(uuid) from public, anon, authenticated;

create or replace function public.my_age_band()
returns text language sql stable security definer set search_path = public as $$
  select public.age_band_of(auth.uid());
$$;

-- Set once. Changing it later (to hop bands) goes through support.
create or replace function public.set_my_birth_year(p_year int)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  y int := extract(year from now())::int;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_year is null or p_year < y - 100 or p_year > y - 13 then
    raise exception 'Enter a real birth year. You need to be 13 or older.' using errcode = '22023';
  end if;
  if exists (select 1 from profile_private where user_id = me) then
    raise exception 'Your birth year is already set. Contact support to change it.'
      using errcode = '23505';
  end if;
  insert into profile_private (user_id, birth_year) values (me, p_year);
  return public.age_band_of(me);
end $$;

-- Data export now includes interests and birth year: the round-2 export is kept as the base.
alter function public.export_my_data() rename to export_my_data_base;
revoke execute on function public.export_my_data_base() from public, anon, authenticated;
create function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_base()
    || jsonb_build_object(
      'interests', (select to_jsonb(interests) from profiles where id = auth.uid()),
      'birth_year', (select birth_year from profile_private where user_id = auth.uid()))
  where auth.uid() is not null;
$$;

revoke execute on function public.export_my_data(), public.my_age_band(),
  public.set_my_birth_year(int) from public, anon;
grant execute on function public.export_my_data(), public.my_age_band(),
  public.set_my_birth_year(int) to authenticated;

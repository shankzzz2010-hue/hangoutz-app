-- Interests of your own (founder request, 2026-12-08: an "Other" option you can type into).
-- Kept apart from profiles.interests, whose keys are validated and feed recommendations.
-- Up to 5, each 2 to 30 characters, checked for profanity by the profiles trigger.
create or replace function public.custom_interests_ok(xs text[])
returns boolean language sql immutable set search_path = public as $$
  select coalesce(array_length(xs, 1), 0) <= 5
     and not exists (
       select 1 from unnest(xs) x
       where x is null or char_length(btrim(x)) not between 2 and 30 or x <> btrim(x)
     )
     and (select count(distinct lower(x)) from unnest(xs) x) = coalesce(array_length(xs, 1), 0)
$$;

alter table public.profiles
  add column custom_interests text[] not null default '{}'
  constraint profiles_custom_interests_ok check (public.custom_interests_ok(custom_interests));

grant update (custom_interests) on public.profiles to authenticated;

drop trigger if exists profiles_no_profanity on public.profiles;
create trigger profiles_no_profanity
  before insert or update on public.profiles
  for each row execute function public.reject_profanity('username', 'display_name', 'interests', 'custom_interests');

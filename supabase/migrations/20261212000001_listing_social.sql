-- Spec v2 Phase 5: friends' interest in listings, and listings shared to groups.
--
-- Who sees what (ADR-033):
--   * A friend's "saved / interested" is visible only to accepted friends, never strangers, and
--     never across a block. Registered, applied, accepted, completed and tracker notes are never
--     shared with anyone.
--   * profiles.listing_visibility: 'friends' or 'private'. Null means the default, which depends
--     on age: adults share with friends, 13 to 17s (and anyone without a birth year) share with
--     no one until they turn it on.
--   * Raw participation rows stay own-only (RLS unchanged). Friends' interest is only available
--     through friends_interested(), which returns names, never states or notes.

alter table public.profiles
  add column listing_visibility text check (listing_visibility in ('friends', 'private'));
comment on column public.profiles.listing_visibility is
  'Who sees the listings you saved or are interested in. Null = default by age band (ADR-033).';
grant update (listing_visibility) on public.profiles to authenticated;

create or replace function public.listing_visibility_of(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select listing_visibility from profiles where id = p_user),
    case when public.age_band_of(p_user) = 'adult' then 'friends' else 'private' end
  );
$$;
revoke execute on function public.listing_visibility_of(uuid) from public, anon, authenticated;

-- The setting as it applies to you right now (your choice, or the default for your age).
create or replace function public.my_listing_visibility()
returns text language sql stable security definer set search_path = public as $$
  select public.listing_visibility_of(auth.uid()) where auth.uid() is not null;
$$;
revoke execute on function public.my_listing_visibility() from public, anon;
grant execute on function public.my_listing_visibility() to authenticated;

-- Friends who saved or are interested in any of the given listings, and share that with friends.
create or replace function public.friends_interested(p_listings uuid[])
returns table (opportunity_id uuid, user_id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.opportunity_id, f.id, f.display_name, f.avatar_url
  from opportunity_participation p
  join profiles f on f.id = p.user_id
  where auth.uid() is not null
    and cardinality(p_listings) <= 1000
    and p.opportunity_id = any (p_listings)
    and p.user_id <> auth.uid()
    and p.state in ('saved', 'interested', 'link_opened')
    and public.are_friends(auth.uid(), p.user_id)
    and not public.is_blocked_between(auth.uid(), p.user_id)
    and public.listing_visibility_of(p.user_id) = 'friends'
    and public.can_see_opportunity(p.opportunity_id)
  order by p.updated_at desc
  limit 5000;
$$;
revoke execute on function public.friends_interested(uuid[]) from public, anon;
grant execute on function public.friends_interested(uuid[]) to authenticated;

-- Listings a group has shared with itself ----------------------------------------------------

create table public.group_listings (
  group_id uuid not null references public.groups on delete cascade,
  opportunity_id uuid not null references public.opportunities on delete cascade,
  added_by uuid references public.profiles on delete set null default auth.uid(),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  primary key (group_id, opportunity_id)
);
create index group_listings_opportunity_idx on public.group_listings (opportunity_id);

alter table public.group_listings enable row level security;
create policy group_listings_select on public.group_listings for select to authenticated
  using (public.is_group_member(group_id));
create policy group_listings_insert on public.group_listings for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and added_by = auth.uid()
    and public.can_see_opportunity(opportunity_id)
  );
create policy group_listings_delete on public.group_listings for delete to authenticated
  using (
    public.is_group_member(group_id)
    and (added_by = auth.uid() or public.is_group_owner(group_id))
  );
grant select, insert, delete on public.group_listings to authenticated;

-- Data export (PDPA) gains the new setting and shared listings ------------------------------

alter function public.export_my_data() rename to export_my_data_v4;
revoke execute on function public.export_my_data_v4() from public, anon, authenticated;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v4()
    || jsonb_build_object(
      'listing_visibility', public.listing_visibility_of(auth.uid()),
      'listings_shared_to_groups', (select coalesce(jsonb_agg(jsonb_build_object(
          'group', g.name, 'listing', o.title, 'note', gl.note, 'created_at', gl.created_at)
          order by gl.created_at), '[]')
        from group_listings gl
        join groups g on g.id = gl.group_id
        join opportunities o on o.id = gl.opportunity_id
        where gl.added_by = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

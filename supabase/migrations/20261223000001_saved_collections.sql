-- Saved places, made social (founder request 2026-12-17, ADR-050).
--
-- Saved places are the existing `hearts` (one row per person and place, so a place can never be
-- saved twice); nothing is copied. This migration adds:
--   1. A third hearts visibility, 'selected': only the friends you pick (hearts_audience) see your
--      saved places. 'friends' and 'private' work as before.
--   2. Collections: named lists of places, private, for all friends, or for selected friends
--      (collection_members), who may view or also edit (add and remove places).
--   3. Two read functions that return counts and ids rather than every friend's every heart:
--      shared_saved_places() and friend_saved_counts().
-- Everything runs under RLS; the helpers only ever answer about the caller.

-- 1. Selected friends -----------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_hearts_visibility_check;
alter table public.profiles add constraint profiles_hearts_visibility_check
  check (hearts_visibility in ('friends', 'selected', 'private'));

create table public.hearts_audience (
  owner_id uuid not null references public.profiles on delete cascade,
  friend_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, friend_id),
  check (owner_id <> friend_id)
);
create index hearts_audience_friend_idx on public.hearts_audience (friend_id);
alter table public.hearts_audience enable row level security;
create policy hearts_audience_select on public.hearts_audience for select to authenticated
  using (owner_id = auth.uid());
create policy hearts_audience_insert on public.hearts_audience for insert to authenticated
  with check (owner_id = auth.uid() and public.are_friends(auth.uid(), friend_id));
create policy hearts_audience_delete on public.hearts_audience for delete to authenticated
  using (owner_id = auth.uid());
grant select, insert, delete on public.hearts_audience to authenticated;

-- Who may see someone's hearts and visits: themselves; friends when they share with friends;
-- picked friends when they share with selected friends.
create or replace function public.can_see_activity_of(owner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    owner = auth.uid()
    or (
      public.are_friends(auth.uid(), owner)
      and exists (
        select 1 from profiles p where p.id = owner and (
          p.hearts_visibility = 'friends'
          or (p.hearts_visibility = 'selected' and exists (
            select 1 from hearts_audience a where a.owner_id = owner and a.friend_id = auth.uid()))
        )
      )
    )
  );
$$;

-- 2. Collections --------------------------------------------------------------------------------
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text check (description is null or char_length(description) <= 200),
  visibility text not null default 'private' check (visibility in ('private', 'friends', 'selected')),
  cover_place_id uuid references public.places on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index collections_owner_idx on public.collections (owner_id);

create table public.collection_places (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections on delete cascade,
  place_id uuid not null references public.places on delete cascade,
  added_by uuid default auth.uid() references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  unique (collection_id, place_id)
);
create index collection_places_place_idx on public.collection_places (place_id);

create table public.collection_members (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  permission text not null default 'view' check (permission in ('view', 'edit')),
  joined_at timestamptz not null default now(),
  unique (collection_id, user_id)
);
create index collection_members_user_idx on public.collection_members (user_id);

-- Internal: the caller's relation to a collection. Never answers about anyone else.
create or replace function public.collection_role(c uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then null
    when col.owner_id = auth.uid() then 'owner'
    when public.is_blocked_between(auth.uid(), col.owner_id) then null
    when m.permission = 'edit' then 'edit'
    when m.permission = 'view' then 'view'
    when col.visibility = 'friends' and public.are_friends(auth.uid(), col.owner_id) then 'view'
    else null
  end
  from collections col
  left join collection_members m on m.collection_id = col.id and m.user_id = auth.uid()
  where col.id = c;
$$;
grant execute on function public.collection_role(uuid) to authenticated;
revoke execute on function public.collection_role(uuid) from anon, public;

alter table public.collections enable row level security;
alter table public.collection_places enable row level security;
alter table public.collection_members enable row level security;

create policy collections_select on public.collections for select to authenticated
  using (owner_id = auth.uid() or public.collection_role(id) is not null);
create policy collections_insert on public.collections for insert to authenticated
  with check (owner_id = auth.uid());
create policy collections_update on public.collections for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy collections_delete on public.collections for delete to authenticated
  using (owner_id = auth.uid());
grant select, insert, delete on public.collections to authenticated;
grant update (name, description, visibility, cover_place_id) on public.collections to authenticated;

create policy collection_places_select on public.collection_places for select to authenticated
  using (public.collection_role(collection_id) is not null);
create policy collection_places_insert on public.collection_places for insert to authenticated
  with check (added_by = auth.uid() and public.collection_role(collection_id) in ('owner', 'edit'));
create policy collection_places_delete on public.collection_places for delete to authenticated
  using (public.collection_role(collection_id) in ('owner', 'edit'));
grant select, insert, delete on public.collection_places to authenticated;

-- Members: the owner adds and removes friends; a member can see the other members and leave.
create policy collection_members_select on public.collection_members for select to authenticated
  using (user_id = auth.uid() or public.collection_role(collection_id) is not null);
create policy collection_members_insert on public.collection_members for insert to authenticated
  with check (
    public.collection_role(collection_id) = 'owner'
    and user_id <> auth.uid()
    and public.are_friends(auth.uid(), user_id)
  );
create policy collection_members_update on public.collection_members for update to authenticated
  using (public.collection_role(collection_id) = 'owner')
  with check (public.collection_role(collection_id) = 'owner');
create policy collection_members_delete on public.collection_members for delete to authenticated
  using (user_id = auth.uid() or public.collection_role(collection_id) = 'owner');
grant select, insert, delete on public.collection_members to authenticated;
grant update (permission) on public.collection_members to authenticated;

-- Limits and housekeeping: 50 collections a person, 300 places a collection, 30 members.
create or replace function public.collections_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'collections' then
    if tg_op = 'INSERT' and (select count(*) from collections where owner_id = new.owner_id) >= 50 then
      raise exception 'You can have up to 50 collections' using errcode = '23514';
    end if;
    new.name := btrim(new.name);
    new.description := nullif(btrim(coalesce(new.description, '')), '');
    new.updated_at := now();
  elsif tg_table_name = 'collection_places' then
    if (select count(*) from collection_places where collection_id = new.collection_id) >= 300 then
      raise exception 'A collection holds up to 300 places' using errcode = '23514';
    end if;
    update collections set updated_at = now() where id = new.collection_id;
  elsif tg_table_name = 'collection_members' then
    if (select count(*) from collection_members where collection_id = new.collection_id) >= 30 then
      raise exception 'A collection can be shared with up to 30 friends' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.collections_guard() from public, anon, authenticated;
create trigger collections_guard before insert or update on public.collections
  for each row execute function public.collections_guard();
create trigger collection_places_guard before insert on public.collection_places
  for each row execute function public.collections_guard();
create trigger collection_members_guard before insert on public.collection_members
  for each row execute function public.collections_guard();
create trigger collections_no_profanity before insert or update on public.collections
  for each row execute function public.reject_profanity('name', 'description');

-- Ending a friendship ends what it shared: picked-friend access and collection memberships.
create or replace function public.friendship_ended_cleanup()
returns trigger language plpgsql security definer set search_path = public as $$
declare a uuid := old.requester_id; b uuid := old.addressee_id;
begin
  if tg_op = 'DELETE' or new.status <> 'accepted' then
    delete from hearts_audience where (owner_id = a and friend_id = b) or (owner_id = b and friend_id = a);
    delete from collection_members m using collections c
      where m.collection_id = c.id
        and ((c.owner_id = a and m.user_id = b) or (c.owner_id = b and m.user_id = a));
  end if;
  return null;
end $$;
revoke execute on function public.friendship_ended_cleanup() from public, anon, authenticated;
create trigger friendship_ended_cleanup after update or delete on public.friendships
  for each row when (old.status = 'accepted') execute function public.friendship_ended_cleanup();

-- 3. Shared discovery, computed in the database ------------------------------------------------
-- Places saved by you or friends who share with you, with who saved each (ids only; the app
-- already has your friends' names). Hearts RLS decides whose rows count, so private and
-- not-picked friends never appear. Ordered by: you and friends, then most friends.
create or replace function public.shared_saved_places(p_limit int default 200)
returns table (place_id uuid, saver_ids uuid[], friend_count int, mine boolean)
language sql stable security invoker set search_path = public as $$
  select h.place_id,
         array_agg(h.user_id order by h.created_at) filter (where h.user_id <> auth.uid()),
         (count(*) filter (where h.user_id <> auth.uid()))::int,
         bool_or(h.user_id = auth.uid())
  from hearts h
  join places p on p.id = h.place_id and p.status = 'active'
  group by h.place_id
  having count(*) filter (where h.user_id <> auth.uid()) > 0
  order by bool_or(h.user_id = auth.uid()) desc, count(*) desc, max(h.created_at) desc
  limit least(greatest(coalesce(p_limit, 200), 1), 500);
$$;
grant execute on function public.shared_saved_places(int) to authenticated;
revoke execute on function public.shared_saved_places(int) from anon, public;

-- How many places each friend who shares with you has saved, and how many you share with them.
create or replace function public.friend_saved_counts()
returns table (user_id uuid, saved int, in_common int)
language sql stable security invoker set search_path = public as $$
  select h.user_id, count(*)::int,
         (count(*) filter (where exists (
           select 1 from hearts m where m.user_id = auth.uid() and m.place_id = h.place_id)))::int
  from hearts h
  join places p on p.id = h.place_id and p.status = 'active'
  where h.user_id <> auth.uid()
  group by h.user_id;
$$;
grant execute on function public.friend_saved_counts() to authenticated;
revoke execute on function public.friend_saved_counts() from anon, public;

-- The server (service_role) reaches every table explicitly (ADR-041).
grant all on public.hearts_audience, public.collections, public.collection_places,
  public.collection_members to service_role;
grant execute on function public.shared_saved_places(int), public.friend_saved_counts(),
  public.collection_role(uuid) to service_role;

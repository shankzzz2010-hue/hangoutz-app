-- Helper functions used by RLS policies and RPCs, plus triggers.
-- Policies call SECURITY DEFINER helpers so that a policy on table A that needs to look at
-- table B never recurses through B's own policies.

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'blocked'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid is not null and exists (select 1 from admins where user_id = uid);
$$;

-- Can the current user see `owner`'s hearts and visits? Own, or a friend who shares them.
create or replace function public.can_see_activity_of(owner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    owner = auth.uid()
    or (
      public.are_friends(auth.uid(), owner)
      and exists (select 1 from profiles where id = owner and hearts_visibility = 'friends')
    )
  );
$$;

-- Profiles you may read: yourself, friends, anyone you have a pending request with, and
-- people you share a group or plan with. Strangers only via exact-username search (minors).
create or replace function public.can_see_profile(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    target = auth.uid()
    or (
      not public.is_blocked_between(auth.uid(), target)
      and (
        exists (
          select 1 from friendships
          where status in ('accepted', 'pending')
            and ((requester_id = auth.uid() and addressee_id = target)
              or (requester_id = target and addressee_id = auth.uid()))
        )
        or exists (
          select 1
          from group_members m1
          join groups g on g.id = m1.group_id
          left join group_members m2 on m2.group_id = g.id
          where (m1.user_id = auth.uid() or g.owner_id = auth.uid())
            and (m2.user_id = target or g.owner_id = target)
        )
      )
    )
  );
$$;

create or replace function public.is_group_owner(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from groups where id = gid and owner_id = auth.uid());
$$;

create or replace function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from groups where id = gid and owner_id = auth.uid())
      or exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;

-- Creator, group owner/members, picked invitees, and signed-in people who voted via the link.
create or replace function public.is_plan_participant(pid uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid is not null and exists (
    select 1 from plans p
    where p.id = pid and (
      p.creator_id = uid
      or exists (select 1 from groups g where g.id = p.group_id and g.owner_id = uid)
      or exists (select 1 from group_members gm where gm.group_id = p.group_id and gm.user_id = uid)
      or exists (select 1 from plan_invitees i where i.plan_id = p.id and i.user_id = uid)
      or exists (select 1 from plan_voters v where v.plan_id = p.id and v.user_id = uid)
    )
  );
$$;

create or replace function public.is_plan_creator(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from plans where id = pid and creator_id = auth.uid());
$$;

-- Triggers ------------------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger places_touch before update on public.places
  for each row execute function public.touch_updated_at();
create trigger votes_touch before update on public.votes
  for each row execute function public.touch_updated_at();

-- Account deletion leaves plan_voters rows (other people's tallies stay correct) but removes
-- the name, so nothing personal survives (PDPA).
create or replace function public.anonymise_voter_on_profile_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update plan_voters set display_name = 'Former member' where user_id = old.id;
  return old;
end;
$$;
create trigger profiles_anonymise_votes before delete on public.profiles
  for each row execute function public.anonymise_voter_on_profile_delete();

-- First-party analytics events, written by triggers so clients cannot fake them.
create or replace function public.log_event(p_name text, p_user uuid, p_plan uuid)
returns void language sql security definer set search_path = public as $$
  insert into events (name, user_id, plan_id) values (p_name, p_user, p_plan);
$$;

create or replace function public.on_profile_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform log_event('signup', new.id, null);
  return new;
end;
$$;
create trigger profiles_event after insert on public.profiles
  for each row execute function public.on_profile_created();

create or replace function public.on_plan_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform log_event('plan_created', new.creator_id, new.id);
  elsif new.status = 'locked' and old.status <> 'locked' then
    perform log_event('plan_locked', new.creator_id, new.id);
  elsif new.status = 'cancelled' and old.status <> 'cancelled' then
    perform log_event('plan_cancelled', new.creator_id, new.id);
  end if;
  return new;
end;
$$;
create trigger plans_event after insert or update of status on public.plans
  for each row execute function public.on_plan_changed();

create or replace function public.on_voter_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform log_event(
    case when new.user_id is null then 'guest_voter_joined' else 'member_voter_joined' end,
    new.user_id, new.plan_id);
  return new;
end;
$$;
create trigger plan_voters_event after insert on public.plan_voters
  for each row execute function public.on_voter_created();

-- Helpers are for policies and other functions; nobody calls log_event directly.
revoke execute on function public.log_event(text, uuid, uuid) from public, anon, authenticated;

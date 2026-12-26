-- The relationship helpers that policies use (are_friends, is_blocked_between, is_admin,
-- is_plan_participant, can_access_conversation) are SECURITY DEFINER and granted to the API
-- roles, so a signed-in user could call them directly with anybody's ids and map who is friends
-- with whom, who blocked whom, who is an admin or who is in a plan (security review
-- 2026-12-15). Policies only ever ask about the caller, so the helpers now answer only that
-- when the request comes through the API:
--
--   * one-person helpers return false for anyone but the caller;
--   * two-person helpers refuse (42501) unless the caller is one of the two. Refusing rather
--     than returning false matters for is_blocked_between, where false would mean "allowed".
--
-- The role setting is what PostgREST (and the test suite's tests.login) sets for the request.
-- SECURITY DEFINER changes current_user but not this setting, so a definer function called
-- from the API is checked the same way; the database owner, cron jobs and service_role (edge
-- functions) are not API callers and keep the full answer.

create or replace function public.is_api_caller()
returns boolean language sql stable set search_path = public as $$
  select coalesce(current_setting('role', true), '') in ('anon', 'authenticated');
$$;
revoke all on function public.is_api_caller() from public;
grant execute on function public.is_api_caller() to anon, authenticated, service_role;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if public.is_api_caller() and auth.uid() is distinct from a and auth.uid() is distinct from b then
    raise exception 'you can only ask about yourself' using errcode = '42501';
  end if;
  return exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
end;
$$;

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if public.is_api_caller() and auth.uid() is distinct from a and auth.uid() is distinct from b then
    raise exception 'you can only ask about yourself' using errcode = '42501';
  end if;
  return exists (
    select 1 from friendships
    where status = 'blocked'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
end;
$$;

create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid is not null
    and (not public.is_api_caller() or uid is not distinct from auth.uid())
    and exists (select 1 from admins where user_id = uid);
$$;

create or replace function public.is_plan_participant(pid uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid is not null
    and (not public.is_api_caller() or uid is not distinct from auth.uid())
    and exists (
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

create or replace function public.can_access_conversation(cid uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid is not null
    and (not public.is_api_caller() or uid is not distinct from auth.uid())
    and exists (
      select 1 from conversations c
      where c.id = cid and (
        (c.kind = 'group' and exists (
           select 1 from groups g where g.id = c.group_id and (
             g.owner_id = uid
             or exists (select 1 from group_members m where m.group_id = g.id and m.user_id = uid))))
        or (c.kind = 'dm'
            and exists (select 1 from dm_members d where d.conversation_id = c.id and d.user_id = uid)
            and not exists (
              select 1 from dm_members o
              where o.conversation_id = c.id and o.user_id <> uid
                and (public.is_blocked_between(uid, o.user_id) or not public.are_friends(uid, o.user_id))))
      )
    );
$$;


-- nominate_for_plan checks a block between the plan's organiser and the nominee, neither of
-- whom need be the caller, so it uses an internal check the API cannot call.
create or replace function public.blocked_pair(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'blocked'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;
revoke all on function public.blocked_pair(uuid, uuid) from public, anon, authenticated;
grant execute on function public.blocked_pair(uuid, uuid) to service_role;

create or replace function public.nominate_for_plan(p_plan uuid, p_nominee uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  p record;
begin
  select * into p from plans where id = p_plan;
  if p is null or not exists (select 1 from public.plan_member_ids(p_plan) m where m = me) then
    raise exception 'only people in this plan can suggest someone' using errcode = '42501';
  end if;
  if p.status <> 'voting' then raise exception 'this plan is closed' using errcode = '22023'; end if;
  if p.guest_list_mode <> 'vote' and p.creator_id <> me then
    raise exception 'only the organiser picks who joins this plan' using errcode = '42501';
  end if;
  if not public.are_friends(me, p_nominee) or public.blocked_pair(p.creator_id, p_nominee) then
    raise exception 'you can only suggest your friends' using errcode = '42501';
  end if;
  if exists (select 1 from public.plan_member_ids(p_plan) m where m = p_nominee) then
    return 'added';
  end if;
  if p.guest_list_mode = 'creator' then
    insert into plan_invitees (plan_id, user_id) values (p_plan, p_nominee) on conflict do nothing;
    return 'added';
  end if;
  insert into plan_nominations (plan_id, nominee_id, nominated_by) values (p_plan, p_nominee, me)
  on conflict (plan_id, nominee_id) do update set status = 'open', nominated_by = me
    where plan_nominations.status = 'rejected';
  insert into nomination_votes (plan_id, nominee_id, voter_id, approve)
  values (p_plan, p_nominee, me, true)
  on conflict (plan_id, nominee_id, voter_id) do update set approve = true;
  return public.settle_nomination(p_plan, p_nominee);
end;
$$;

-- create or replace keeps the existing grants; restated so the migration reads on its own.
grant execute on function public.are_friends(uuid, uuid) to anon, authenticated, service_role;
grant execute on function public.is_blocked_between(uuid, uuid) to anon, authenticated, service_role;
grant execute on function public.is_admin(uuid) to anon, authenticated, service_role;
grant execute on function public.is_plan_participant(uuid, uuid) to anon, authenticated, service_role;
grant execute on function public.can_access_conversation(uuid, uuid) to anon, authenticated, service_role;

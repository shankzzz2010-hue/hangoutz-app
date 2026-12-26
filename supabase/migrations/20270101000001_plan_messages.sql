-- v4 release 5 (ADR-067): asking friends out like a text. Close friends (a private list), a message
-- on a plan with who it goes to, "I'm in" in one tap, and a chat for the people who said yes.

-- Close friends ------------------------------------------------------------------------------------
-- Only the owner ever reads or writes this. No admin policy, and nobody is told they are on it.
create table if not exists public.close_friends (
  owner_id uuid not null references public.profiles on delete cascade default auth.uid(),
  friend_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, friend_id),
  check (owner_id <> friend_id)
);
create index if not exists close_friends_friend_idx on public.close_friends (friend_id);
alter table public.close_friends enable row level security;
create policy close_friends_select on public.close_friends for select to authenticated
  using (owner_id = auth.uid());
create policy close_friends_insert on public.close_friends for insert to authenticated
  with check (owner_id = auth.uid() and public.are_friends(auth.uid(), friend_id));
create policy close_friends_delete on public.close_friends for delete to authenticated
  using (owner_id = auth.uid());
revoke all on public.close_friends from public, anon, authenticated;
grant select, delete on public.close_friends to authenticated;
grant insert (friend_id) on public.close_friends to authenticated;
grant select, insert, update, delete on public.close_friends to service_role;

-- Unfriending or blocking (which ends the friendship) takes both people off each other's list.
create or replace function public.close_friends_cleanup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' or new.status <> 'accepted' then
    delete from close_friends
      where (owner_id = old.requester_id and friend_id = old.addressee_id)
         or (owner_id = old.addressee_id and friend_id = old.requester_id);
  end if;
  return null;
end $$;
revoke execute on function public.close_friends_cleanup() from public, anon, authenticated;
drop trigger if exists close_friends_cleanup on public.friendships;
create trigger close_friends_cleanup after update or delete on public.friendships
  for each row when (old.status = 'accepted') execute function public.close_friends_cleanup();

-- The message on a plan ------------------------------------------------------------------------------
-- Not readable through the API: the functions below decide who sees a message, and only its sender
-- is ever told who it went to.
create table if not exists public.plan_messages (
  plan_id uuid primary key references public.plans on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 200),
  audience text not null check (audience in ('friends', 'close', 'group', 'picked')),
  created_at timestamptz not null default now()
);
create table if not exists public.plan_message_people (
  plan_id uuid not null references public.plan_messages on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  primary key (plan_id, user_id)
);
create index if not exists plan_message_people_user_idx on public.plan_message_people (user_id);
alter table public.plan_messages enable row level security;
alter table public.plan_message_people enable row level security;
revoke all on public.plan_messages, public.plan_message_people from public, anon, authenticated;
grant select, insert, update, delete on public.plan_messages, public.plan_message_people to service_role;
drop trigger if exists plan_messages_no_profanity on public.plan_messages;
create trigger plan_messages_no_profanity before insert or update on public.plan_messages
  for each row execute function public.reject_profanity('body');

-- Who a message is for. Always today's friends and today's list: ending a friendship, blocking or
-- leaving the close friends list hides it at once.
create or replace function public._message_is_for(p_plan uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from plan_messages m join plans p on p.id = m.plan_id
    where m.plan_id = p_plan and p_user is not null and (
      p.creator_id = p_user
      or (m.audience = 'group' and not public.blocked_pair(p.creator_id, p_user) and (
            exists (select 1 from groups g where g.id = p.group_id and g.owner_id = p_user)
            or exists (select 1 from group_members gm where gm.group_id = p.group_id and gm.user_id = p_user)))
      or (m.audience <> 'group'
          and exists (select 1 from friendships f where f.status = 'accepted'
                and ((f.requester_id = p.creator_id and f.addressee_id = p_user)
                  or (f.requester_id = p_user and f.addressee_id = p.creator_id)))
          and (m.audience = 'friends'
            or (m.audience = 'close' and exists (select 1 from close_friends c
                  where c.owner_id = p.creator_id and c.friend_id = p_user))
            or (m.audience = 'picked' and exists (select 1 from plan_message_people pp
                  where pp.plan_id = p.id and pp.user_id = p_user))))));
$$;
revoke execute on function public._message_is_for(uuid, uuid) from public, anon, authenticated;
grant execute on function public._message_is_for(uuid, uuid) to service_role;

-- Off the strip once the plan starts, or a day after it was sent when no time was set.
create or replace function public._message_open(p_status text, p_starts timestamptz, p_sent timestamptz)
returns boolean language sql stable set search_path = public as $$
  select p_status = 'voting' and coalesce(p_starts, p_sent + interval '24 hours') > now();
$$;
revoke execute on function public._message_open(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public._message_open(text, timestamptz, timestamptz) to service_role;

-- A chat for a plan ------------------------------------------------------------------------------------
alter table public.conversations add column if not exists plan_id uuid unique references public.plans on delete cascade;
alter table public.conversations drop constraint if exists conversations_kind_check;
alter table public.conversations add constraint conversations_kind_check check (kind in ('dm', 'group', 'plan'));
alter table public.conversations drop constraint if exists conversations_plan_check;
alter table public.conversations add constraint conversations_plan_check check ((kind = 'plan') = (plan_id is not null));

-- In a plan's chat: its organiser, and friends of the organiser who said yes. Someone who only
-- holds the link is never in it (no messages between strangers).
create or replace function public._in_plan_chat(p_plan uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from plans p where p.id = p_plan and p.group_id is null and p_user is not null and (
      p.creator_id = p_user
      or (exists (select 1 from plan_voters v join plan_responses r on r.voter_id = v.id
                  where v.plan_id = p.id and v.user_id = p_user and r.value = 'yes')
          and exists (select 1 from friendships f where f.status = 'accepted'
                and ((f.requester_id = p.creator_id and f.addressee_id = p_user)
                  or (f.requester_id = p_user and f.addressee_id = p.creator_id))))));
$$;
revoke execute on function public._in_plan_chat(uuid, uuid) from public, anon, authenticated;
grant execute on function public._in_plan_chat(uuid, uuid) to service_role;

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
        or (c.kind = 'plan' and public._in_plan_chat(c.plan_id, uid))
      )
    );
$$;
grant execute on function public.can_access_conversation(uuid, uuid) to anon, authenticated, service_role;

create or replace function public.open_plan_chat(p_plan uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid; g uuid;
begin
  select group_id into g from plans where id = p_plan;
  if g is not null then return public.open_group_chat(g); end if;
  if not public._in_plan_chat(p_plan, auth.uid()) then
    raise exception 'the chat is for friends who said yes' using errcode = '42501';
  end if;
  insert into conversations (kind, plan_id) values ('plan', p_plan) on conflict (plan_id) do nothing;
  select id into cid from conversations where plan_id = p_plan;
  return cid;
end $$;
revoke execute on function public.open_plan_chat(uuid) from public, anon;
grant execute on function public.open_plan_chat(uuid) to authenticated, service_role;

-- A chat message can carry a plan. Only the function below sets it.
alter table public.messages add column if not exists plan_id uuid references public.plans on delete set null;
create index if not exists messages_plan_idx on public.messages (plan_id) where plan_id is not null;
alter policy messages_insert on public.messages
  with check (sender_id = auth.uid() and plan_id is null and public.can_access_conversation(conversation_id));

drop function if exists public.list_conversations();
create function public.list_conversations()
returns table (
  id uuid, kind text, group_id uuid, title text, other_id uuid, other_username text,
  last_body text, last_at timestamptz, last_sender_id uuid, last_sender_name text, unread int,
  plan_id uuid)
language sql stable security definer set search_path = public as $$
  with mine as (
    select c.* from conversations c where public.can_access_conversation(c.id)
  ), last as (
    select distinct on (m.conversation_id) m.conversation_id, m.body, m.created_at, m.sender_id
    from messages m join mine on mine.id = m.conversation_id
    order by m.conversation_id, m.created_at desc
  )
  select c.id, c.kind, c.group_id,
         coalesce(g.name, op.display_name, p.title, 'Chat') as title,
         op.id, op.username,
         l.body, l.created_at, l.sender_id, sp.display_name,
         (select count(*)::int from messages m
           where m.conversation_id = c.id and m.sender_id is distinct from auth.uid()
             and m.created_at > coalesce(
               (select r.read_at from conversation_reads r
                 where r.conversation_id = c.id and r.user_id = auth.uid()), '-infinity')),
         c.plan_id
  from mine c
  left join groups g on g.id = c.group_id
  left join plans p on p.id = c.plan_id
  left join dm_members od on od.conversation_id = c.id and od.user_id <> auth.uid()
  left join profiles op on op.id = od.user_id
  left join last l on l.conversation_id = c.id
  left join profiles sp on sp.id = l.sender_id
  -- An empty plan chat leaves the list a day after the plan (or after a quiet day, if undated).
  where c.kind = 'group' or l.body is not null
     or (c.kind = 'plan' and p.status <> 'cancelled' and coalesce(p.starts_at, c.created_at) > now() - interval '1 day')
  order by coalesce(l.created_at, c.created_at) desc;
$$;
revoke execute on function public.list_conversations() from public, anon;
grant execute on function public.list_conversations() to authenticated, service_role;

-- Who has written in a chat you are in: a name and picture, nothing else. Friends of a friend meet in
-- a plan's chat, and their full profiles stay closed to each other.
create or replace function public.chat_people(p_conversation uuid)
returns table (id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.avatar_url from profiles p
  where public.can_access_conversation(p_conversation)
    and p.id in (select m.sender_id from messages m where m.conversation_id = p_conversation);
$$;
revoke execute on function public.chat_people(uuid) from public, anon;
grant execute on function public.chat_people(uuid) to authenticated, service_role;

-- Send it ------------------------------------------------------------------------------------------------
create or replace function public.send_plan_message(
  p_body text, p_audience text, p_starts_at timestamptz default null, p_location jsonb default null,
  p_people uuid[] default '{}', p_group uuid default null
) returns table (id uuid, share_code text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  msg text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
  people uuid[] := array(select distinct x from unnest(coalesce(p_people, '{}')) x where x is not null);
  made record;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if char_length(msg) not between 1 and 200 then
    raise exception 'a message is 1 to 200 characters' using errcode = '22023';
  end if;
  if p_audience is null or p_audience not in ('friends', 'close', 'group', 'picked') then
    raise exception 'pick who it goes to' using errcode = '22023';
  end if;
  if p_starts_at is not null and p_starts_at < now() - interval '5 minutes' then
    raise exception 'that time has passed' using errcode = '22023';
  end if;
  if (p_audience = 'group') <> (p_group is not null) then
    raise exception 'pick a group' using errcode = '22023';
  end if;
  if p_audience = 'picked' then
    if cardinality(people) not between 1 and 30 then
      raise exception 'pick 1 to 30 friends' using errcode = '22023';
    end if;
    if exists (select 1 from unnest(people) x where not public.are_friends(me, x)) then
      raise exception 'you can only ask friends' using errcode = '42501';
    end if;
  end if;
  if p_audience = 'close' and not exists (select 1 from close_friends where owner_id = me) then
    raise exception 'pick your close friends first' using errcode = '22023';
  end if;

  -- The message is the plan's text; the title is as much of it as a title holds.
  select * into made from public.create_timeline_plan(
    case when char_length(msg) <= 60 then msg else rtrim(left(msg, 57)) || '…' end,
    null, null, p_group, '{}'::uuid[],
    jsonb_build_array(jsonb_build_object('starts_at', p_starts_at,
      'location', coalesce(p_location, '{"name": "Place to be decided"}'::jsonb))),
    'creator', 'spontaneous', null);

  insert into plan_messages (plan_id, body, audience) values (made.id, msg, p_audience);
  if p_audience = 'picked' then
    insert into plan_message_people (plan_id, user_id) select made.id, x from unnest(people) x;
  end if;
  if p_audience = 'group' then
    insert into messages (conversation_id, sender_id, body, plan_id)
    values (public.open_group_chat(p_group), me, msg, made.id);
  end if;
  return query select made.id, made.share_code;
end $$;
revoke execute on function public.send_plan_message(text, text, timestamptz, jsonb, uuid[], uuid) from public, anon;
grant execute on function public.send_plan_message(text, text, timestamptz, jsonb, uuid[], uuid) to authenticated, service_role;

-- "I'm in" ('yes'), wanting a change first ('maybe'), or neither any more (null). Whoever answers
-- gets the plan; taking it back takes them out again.
create or replace function public.answer_plan_message(p_plan uuid, p_value text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  p plans;
  sent timestamptz;
begin
  select * into p from plans where id = p_plan;
  select created_at into sent from plan_messages where plan_id = p_plan;
  if p.id is null or sent is null or not public._message_is_for(p_plan, me) then
    raise exception 'plan not found' using errcode = 'P0002';
  end if;
  if p.creator_id = me then raise exception 'it is your plan' using errcode = '22023'; end if;
  if p_value is null then
    if p.status <> 'voting' then
      raise exception 'this plan is settled; change your answer on its page' using errcode = '22023';
    end if;
    delete from plan_voters where plan_id = p_plan and user_id = me;
    if p.group_id is null then delete from plan_invitees where plan_id = p_plan and user_id = me; end if;
    return;
  end if;
  if p_value not in ('yes', 'maybe') then
    raise exception 'say you are in, or suggest a change' using errcode = '22023';
  end if;
  if not public._message_open(p.status, p.starts_at, sent) then
    raise exception 'this one is over' using errcode = '22023';
  end if;
  perform public._respond(p.share_code, me, null, null, p_value);
  if p.group_id is null then
    insert into plan_invitees (plan_id, user_id) values (p_plan, me) on conflict do nothing;
    if p_value = 'yes' then
      insert into conversations (kind, plan_id) values ('plan', p_plan) on conflict (plan_id) do nothing;
    end if;
  end if;
end $$;
revoke execute on function public.answer_plan_message(uuid, text) from public, anon;
grant execute on function public.answer_plan_message(uuid, text) to authenticated, service_role;

-- The strip (no group), or the messages in one group's chat (open or not, newest 100). How many are
-- in, never who. Only the sender learns who it went to.
create or replace function public.plan_messages_for_me(p_group uuid default null)
returns table (
  plan_id uuid, share_code text, sender_id uuid, sender_name text, sender_avatar text, body text, sent_at timestamptz,
  starts_at timestamptz, stop_id uuid, place_name text, place_address text, place_id uuid,
  lat double precision, lng double precision, my_answer text, in_count int, open boolean, status text, audience text)
language sql stable security definer set search_path = public as $$
  select p.id, p.share_code, p.creator_id, pr.display_name, pr.avatar_url, m.body, m.created_at,
         p.starts_at, s.id, s.name, s.address, s.place_id, s.lat, s.lng,
         (select r.value from plan_voters v join plan_responses r on r.voter_id = v.id
           where v.plan_id = p.id and v.user_id = auth.uid()),
         (select count(*)::int from plan_responses r where r.plan_id = p.id and r.value = 'yes'),
         public._message_open(p.status, p.starts_at, m.created_at), p.status,
         case when p.creator_id = auth.uid() then m.audience end
  from plan_messages m
  join plans p on p.id = m.plan_id
  join profiles pr on pr.id = p.creator_id
  left join lateral (select * from plan_stops x where x.plan_id = p.id order by x.position limit 1) s on true
  where auth.uid() is not null and public._message_is_for(p.id, auth.uid())
    and case when p_group is null
      then m.audience <> 'group' and public._message_open(p.status, p.starts_at, m.created_at)
      else p.group_id = p_group end
  order by (p.creator_id = auth.uid()), m.created_at desc
  limit 100;
$$;
revoke execute on function public.plan_messages_for_me(uuid) from public, anon;
grant execute on function public.plan_messages_for_me(uuid) to authenticated, service_role;

-- A copy of your data ---------------------------------------------------------------------------------------
-- Your list is yours. That someone else has you on theirs is not in here, because nobody is told.
alter function public.export_my_data() rename to export_my_data_v13;
revoke execute on function public.export_my_data_v13() from public, anon, authenticated;
grant execute on function public.export_my_data_v13() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v13() || jsonb_build_object(
    'close_friends', (select coalesce(jsonb_agg(p.username order by p.username), '[]')
       from close_friends c join profiles p on p.id = c.friend_id where c.owner_id = auth.uid()),
    'plan_messages', (select coalesce(jsonb_agg(jsonb_build_object('message', m.body, 'sent_to', m.audience,
         'on', m.created_at::date) order by m.created_at), '[]')
       from plan_messages m join plans p on p.id = m.plan_id where p.creator_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

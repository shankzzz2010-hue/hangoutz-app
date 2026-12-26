-- Round 2: chats between friends and in groups, single-place plans from mutual hearts, and
-- "vote on who joins" guest lists. Plain-English rules: docs/database.md.

-- ---------------------------------------------------------------------------------------------
-- Chats
-- ---------------------------------------------------------------------------------------------
-- A conversation is either a DM between two friends or the chat of one group. Membership of a
-- group chat is the group's membership (never stored twice, so leaving the group = leaving
-- the chat). DM membership is the two people in `dm_members`.
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('dm', 'group')),
  group_id uuid unique references public.groups on delete cascade,
  -- Sorted "uuid:uuid" of the two people, so a pair has at most one DM.
  dm_key text unique,
  created_at timestamptz not null default now(),
  check ((kind = 'group') = (group_id is not null)),
  check ((kind = 'dm') = (dm_key is not null))
);

create table public.dm_members (
  conversation_id uuid references public.conversations on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  primary key (conversation_id, user_id)
);
create index dm_members_user_idx on public.dm_members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  -- Deleting an account deletes the person's messages too (PDPA erasure).
  sender_id uuid references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);

-- Where each person has read up to (unread badges). One row per person per conversation.
create table public.conversation_reads (
  conversation_id uuid references public.conversations on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

-- Reported messages: a copy of the text is kept for the admin to review, because the sender
-- may delete the original. Deleted with the report once resolved (operations.md).
create table public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references public.messages on delete set null,
  conversation_id uuid references public.conversations on delete set null,
  reporter_id uuid references public.profiles on delete set null,
  sender_id uuid references public.profiles on delete set null,
  body_copy text not null,
  reason text not null check (reason in ('harassment', 'spam', 'inappropriate', 'other')),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- Who may read and write a conversation: DM = both people while still friends and not
-- blocked; group = current group owner and members.
create or replace function public.can_access_conversation(cid uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid is not null and exists (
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

alter table public.conversations enable row level security;
alter table public.dm_members enable row level security;
alter table public.messages enable row level security;
alter table public.conversation_reads enable row level security;
alter table public.message_reports enable row level security;

create policy conversations_select on public.conversations for select to authenticated
  using (public.can_access_conversation(id));
create policy dm_members_select on public.dm_members for select to authenticated
  using (public.can_access_conversation(conversation_id));
create policy messages_select on public.messages for select to authenticated
  using (public.can_access_conversation(conversation_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_access_conversation(conversation_id));
-- Unsend: your own messages only.
create policy messages_delete on public.messages for delete to authenticated
  using (sender_id = auth.uid());
create policy reads_own on public.conversation_reads for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_access_conversation(conversation_id));
create policy message_reports_admin_select on public.message_reports for select to authenticated
  using (public.is_admin());
create policy message_reports_admin_update on public.message_reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy message_reports_admin_delete on public.message_reports for delete to authenticated
  using (public.is_admin());

-- Flood protection: 30 messages a minute per person.
create or replace function public.on_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.hit_rate_limit('msg:' || new.sender_id::text, 30, 60) then
    raise exception 'slow down: too many messages' using errcode = '54000';
  end if;
  new.body := btrim(new.body);
  new.created_at := now();
  return new;
end;
$$;
create trigger messages_rate_limit before insert on public.messages
  for each row execute function public.on_message_insert();

-- Open (or create) the DM with a friend. Returns the conversation id.
create or replace function public.open_dm(p_other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k text;
  cid uuid;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_other = me or not public.are_friends(me, p_other) or public.is_blocked_between(me, p_other) then
    raise exception 'you can only message friends' using errcode = '42501';
  end if;
  k := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  select id into cid from conversations where dm_key = k;
  if cid is null then
    insert into conversations (kind, dm_key) values ('dm', k) returning id into cid;
    insert into dm_members values (cid, me), (cid, p_other);
  end if;
  return cid;
end;
$$;

-- Open (or create) a group's chat. Members only.
create or replace function public.open_group_chat(p_group uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if not public.is_group_member(p_group) then
    raise exception 'not your group' using errcode = '42501';
  end if;
  select id into cid from conversations where group_id = p_group;
  if cid is null then
    insert into conversations (kind, group_id) values ('group', p_group)
    on conflict (group_id) do nothing returning id into cid;
    if cid is null then select id into cid from conversations where group_id = p_group; end if;
  end if;
  return cid;
end;
$$;

-- The chat list: every conversation I can access that has messages (DMs) or is a group I am
-- in, with the latest message and my unread count. Names come from profiles I may see.
create or replace function public.list_conversations()
returns table (
  id uuid, kind text, group_id uuid, title text, other_id uuid, other_username text,
  last_body text, last_at timestamptz, last_sender_id uuid, last_sender_name text, unread int)
language sql stable security definer set search_path = public as $$
  with mine as (
    select c.* from conversations c where public.can_access_conversation(c.id)
  ), last as (
    select distinct on (m.conversation_id) m.conversation_id, m.body, m.created_at, m.sender_id
    from messages m join mine on mine.id = m.conversation_id
    order by m.conversation_id, m.created_at desc
  )
  select c.id, c.kind, c.group_id,
         coalesce(g.name, op.display_name, 'Chat') as title,
         op.id, op.username,
         l.body, l.created_at, l.sender_id, sp.display_name,
         (select count(*)::int from messages m
           where m.conversation_id = c.id and m.sender_id is distinct from auth.uid()
             and m.created_at > coalesce(
               (select r.read_at from conversation_reads r
                 where r.conversation_id = c.id and r.user_id = auth.uid()), '-infinity'))
  from mine c
  left join groups g on g.id = c.group_id
  left join dm_members od on od.conversation_id = c.id and od.user_id <> auth.uid()
  left join profiles op on op.id = od.user_id
  left join last l on l.conversation_id = c.id
  left join profiles sp on sp.id = l.sender_id
  where c.kind = 'group' or l.body is not null
  order by coalesce(l.created_at, c.created_at) desc;
$$;

create or replace function public.mark_conversation_read(p_conversation uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_access_conversation(p_conversation) then
    raise exception 'not your conversation' using errcode = '42501';
  end if;
  insert into conversation_reads (conversation_id, user_id, read_at)
  values (p_conversation, auth.uid(), now())
  on conflict (conversation_id, user_id) do update set read_at = now();
end;
$$;

create or replace function public.report_message(p_message uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select * into m from messages where id = p_message;
  if m is null or not public.can_access_conversation(m.conversation_id) then
    raise exception 'message not found' using errcode = 'P0002';
  end if;
  if m.sender_id = auth.uid() then
    raise exception 'you cannot report your own message' using errcode = '22023';
  end if;
  insert into message_reports (message_id, conversation_id, reporter_id, sender_id, body_copy, reason)
  values (m.id, m.conversation_id, auth.uid(), m.sender_id, m.body, p_reason);
  perform log_event('message_reported', auth.uid(), null);
end;
$$;

-- Data minimisation: messages older than 90 days are deleted. Scheduled daily with pg_cron
-- when available (Supabase: Database > Extensions > pg_cron, free).
create or replace function public.purge_old_messages()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from messages where created_at < now() - interval '90 days';
  get diagnostics n = row_count;
  delete from message_reports where resolved and created_at < now() - interval '30 days';
  return n;
end;
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('purge-old-messages', '23 19 * * *', 'select public.purge_old_messages()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end;
$$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Plans from mutual hearts, and voting on who joins
-- ---------------------------------------------------------------------------------------------
-- 'creator': the creator alone decides who is invited (the original behaviour).
-- 'vote': anyone in the plan can nominate a friend; a majority of the people already in
-- decides. The nominator's own nomination counts as a yes.
alter table public.plans
  add column guest_list_mode text not null default 'creator'
    check (guest_list_mode in ('creator', 'vote'));

create table public.plan_nominations (
  plan_id uuid references public.plans on delete cascade,
  nominee_id uuid references public.profiles on delete cascade,
  nominated_by uuid references public.profiles on delete set null,
  status text not null default 'open' check (status in ('open', 'added', 'rejected')),
  created_at timestamptz not null default now(),
  primary key (plan_id, nominee_id)
);

create table public.nomination_votes (
  plan_id uuid,
  nominee_id uuid,
  voter_id uuid references public.profiles on delete cascade,
  approve boolean not null,
  created_at timestamptz not null default now(),
  primary key (plan_id, nominee_id, voter_id),
  foreign key (plan_id, nominee_id) references public.plan_nominations on delete cascade
);

alter table public.plan_nominations enable row level security;
alter table public.nomination_votes enable row level security;
create policy plan_nominations_select on public.plan_nominations for select to authenticated
  using (public.is_plan_participant(plan_id));
create policy nomination_votes_select on public.nomination_votes for select to authenticated
  using (public.is_plan_participant(plan_id));

-- The people "in" a plan: creator, group owner and members, invitees. (Voters through the
-- link are not counted: anyone with the link can vote on places, not on people.)
create or replace function public.plan_member_ids(pid uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select creator_id from plans where id = pid
  union select g.owner_id from plans p join groups g on g.id = p.group_id where p.id = pid
  union select gm.user_id from plans p join group_members gm on gm.group_id = p.group_id where p.id = pid
  union select user_id from plan_invitees where plan_id = pid;
$$;

create or replace function public.settle_nomination(pid uuid, nominee uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  members int;
  yes int;
  no int;
  result text := 'open';
begin
  select count(*) into members from public.plan_member_ids(pid) m where m <> nominee;
  select count(*) filter (where approve), count(*) filter (where not approve)
    into yes, no from nomination_votes where plan_id = pid and nominee_id = nominee;
  if yes * 2 > members then
    insert into plan_invitees (plan_id, user_id) values (pid, nominee) on conflict do nothing;
    result := 'added';
  elsif no * 2 >= members then
    result := 'rejected';
  end if;
  update plan_nominations set status = result where plan_id = pid and nominee_id = nominee;
  return result;
end;
$$;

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
  if not public.are_friends(me, p_nominee) or public.is_blocked_between(p.creator_id, p_nominee) then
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

create or replace function public.vote_nomination(p_plan uuid, p_nominee uuid, p_approve boolean)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.plan_member_ids(p_plan) m where m = me) then
    raise exception 'only people in this plan can vote on who joins' using errcode = '42501';
  end if;
  if not exists (select 1 from plan_nominations
                 where plan_id = p_plan and nominee_id = p_nominee and status = 'open') then
    raise exception 'that vote is already decided' using errcode = '22023';
  end if;
  if not exists (select 1 from plans where id = p_plan and status = 'voting') then
    raise exception 'this plan is closed' using errcode = '22023';
  end if;
  insert into nomination_votes (plan_id, nominee_id, voter_id, approve)
  values (p_plan, p_nominee, me, p_approve)
  on conflict (plan_id, nominee_id, voter_id) do update set approve = excluded.approve,
    created_at = now();
  return public.settle_nomination(p_plan, p_nominee);
end;
$$;

-- create_plan: now 1 to 8 places (a single place = "are you in?") and a guest-list mode.
drop function public.create_plan(text, timestamptz, timestamptz, int, text[], text[], uuid, uuid[], jsonb);
create function public.create_plan(
  p_title text,
  p_starts_at timestamptz,
  p_vote_deadline timestamptz,
  p_budget_max int,
  p_areas text[],
  p_tags text[],
  p_group_id uuid,
  p_invitee_ids uuid[],
  p_options jsonb,
  p_guest_list_mode text default 'creator'
) returns table (id uuid, share_code text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  n int;
  new_id uuid;
  code text;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not exists (select 1 from profiles where profiles.id = me) then
    raise exception 'finish setting up your profile first' using errcode = '42501';
  end if;
  if p_group_id is not null and not public.is_group_member(p_group_id) then
    raise exception 'not your group' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_invitee_ids, '{}')) as i(uid)
    where not public.are_friends(me, i.uid)
  ) then
    raise exception 'you can only invite friends' using errcode = '42501';
  end if;
  if coalesce(p_guest_list_mode, 'creator') not in ('creator', 'vote') then
    raise exception 'unknown guest list mode' using errcode = '22023';
  end if;

  n := jsonb_array_length(coalesce(p_options, '[]'::jsonb));
  if n < 1 or n > 8 then
    raise exception 'a plan needs 1 to 8 places' using errcode = '22023';
  end if;
  if (select count(distinct (o ->> 'place_id')::uuid) from jsonb_array_elements(p_options) o) <> n
     or exists (
       select 1 from jsonb_array_elements(p_options) o
       where not exists (
         select 1 from places pl where pl.id = (o ->> 'place_id')::uuid and pl.status = 'active')
     ) then
    raise exception 'every place must be active and listed once' using errcode = '22023';
  end if;

  code := public.new_share_code();
  insert into plans (creator_id, group_id, title, starts_at, vote_deadline, budget_max, areas,
                     tags, share_code, guest_list_mode)
  values (me, p_group_id, btrim(p_title), p_starts_at, p_vote_deadline, p_budget_max,
          coalesce(p_areas, '{}'), coalesce(p_tags, '{}'), code,
          coalesce(p_guest_list_mode, 'creator'))
  returning plans.id into new_id;

  insert into plan_options (plan_id, place_id, position, score)
  select new_id, (o.value ->> 'place_id')::uuid, o.ordinality::int, (o.value ->> 'score')::numeric
  from jsonb_array_elements(p_options) with ordinality as o;

  insert into plan_invitees (plan_id, user_id)
  select new_id, uid from unnest(coalesce(p_invitee_ids, '{}')) as uid
  on conflict do nothing;

  return query select new_id, code;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Privacy centre: "download my data" for the signed-in person (PDPA access, self-service).
-- ---------------------------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object(
        'email', u.email, 'username', p.username, 'display_name', p.display_name,
        'hearts_visibility', p.hearts_visibility, 'age_confirmed_at', p.age_confirmed_at,
        'created_at', p.created_at)
      from profiles p join auth.users u on u.id = p.id where p.id = auth.uid()),
    'hearts', (select coalesce(jsonb_agg(pl.name order by pl.name), '[]')
               from hearts h join places pl on pl.id = h.place_id where h.user_id = auth.uid()),
    'visited', (select coalesce(jsonb_agg(jsonb_build_object('place', pl.name, 'on', v.visited_on)), '[]')
                from visits v join places pl on pl.id = v.place_id where v.user_id = auth.uid()),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('username', o.username, 'status', f.status)), '[]')
                from friendships f
                join profiles o on o.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
                where auth.uid() in (f.requester_id, f.addressee_id)),
    'groups', (select coalesce(jsonb_agg(g.name), '[]') from groups g where public.is_group_member(g.id)),
    'plans_created', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'starts_at', starts_at, 'status', status)), '[]')
                      from plans where creator_id = auth.uid()),
    'votes', (select coalesce(jsonb_agg(jsonb_build_object('plan', p.title, 'place', pl.name, 'vote', v.value)), '[]')
              from plan_voters pv join votes v on v.voter_id = pv.id
              join plans p on p.id = pv.plan_id join places pl on pl.id = v.place_id
              where pv.user_id = auth.uid()),
    'messages_sent', (select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'text', body) order by created_at), '[]')
                      from messages where sender_id = auth.uid())
  ) where auth.uid() is not null;
$$;

-- Moderation: an admin removes the message behind a report (admins cannot read chats, so
-- they act on the report, never on a message id they looked up) and resolves the report.
create or replace function public.admin_remove_reported_message(p_report uuid)
returns void language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  select message_id into mid from message_reports where id = p_report;
  if mid is not null then delete from messages where id = mid; end if;
  update message_reports set resolved = true where id = p_report;
end;
$$;

-- Who is in a plan, for the people in it (names only, like friend search).
create or replace function public.plan_people(p_plan uuid)
returns table (id uuid, username text, display_name text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select pr.id, pr.username::text, pr.display_name, pr.avatar_url
  from public.plan_member_ids(p_plan) m join profiles pr on pr.id = m
  where public.is_plan_participant(p_plan);
$$;

-- Grants: signed-in only.
revoke execute on function public.open_dm(uuid), public.open_group_chat(uuid),
  public.list_conversations(), public.mark_conversation_read(uuid),
  public.report_message(uuid, text), public.nominate_for_plan(uuid, uuid),
  public.vote_nomination(uuid, uuid, boolean), public.export_my_data(), public.plan_people(uuid),
  public.admin_remove_reported_message(uuid),
  public.create_plan(text, timestamptz, timestamptz, int, text[], text[], uuid, uuid[], jsonb, text)
  from public, anon;
grant execute on function public.open_dm(uuid), public.open_group_chat(uuid),
  public.list_conversations(), public.mark_conversation_read(uuid),
  public.report_message(uuid, text), public.nominate_for_plan(uuid, uuid),
  public.vote_nomination(uuid, uuid, boolean), public.export_my_data(), public.plan_people(uuid),
  public.admin_remove_reported_message(uuid),
  public.create_plan(text, timestamptz, timestamptz, int, text[], text[], uuid, uuid[], jsonb, text)
  to authenticated;
revoke execute on function public.purge_old_messages(), public.settle_nomination(uuid, uuid),
  public.plan_member_ids(uuid), public.on_message_insert()
  from public, anon, authenticated;
grant execute on function public.can_access_conversation(uuid, uuid) to authenticated;

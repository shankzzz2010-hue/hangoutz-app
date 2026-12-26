-- Product restructure, phase 1 and 3 (founder spec 2026-12-17, ADR-051).
--
--   * Plans get a kind (spontaneous, scheduled, decide), an optional archive date and no
--     automatic 24-hour deadline. A deadline that passes no longer reads as failure: the app
--     derives Open / Needs a decision / Confirmed / Happened / Didn't go ahead / Archived.
--   * Answers are Going ('yes'), Interested, Maybe and Can't make it ('no'). 'yes' and 'no'
--     keep their stored values so older plans and the web page keep working.
--   * Group decisions: the organiser lists 2 to 6 options, people in the plan vote, the
--     organiser picks one, which becomes the plan's first stop and confirms the plan.
--   * Someone who blocked the organiser, or was blocked, can't join through the share link.
--   * Account reports (harassment, spam, unsafe, impersonation, other) and a moderation log.
--     Only admins read them, never with the reporter's name shown to the reported person.
--   * New accounts keep their saved places private until they choose to share (privacy by
--     default). Existing accounts keep the setting they chose.

-- Plans ---------------------------------------------------------------------------------------
alter table public.plans
  add column if not exists kind text not null default 'scheduled'
    check (kind in ('spontaneous', 'scheduled', 'decide')),
  add column if not exists archived_at timestamptz;

alter table public.plan_responses drop constraint if exists plan_responses_value_check;
alter table public.plan_responses
  add constraint plan_responses_value_check check (value in ('yes', 'interested', 'maybe', 'no'));

create or replace function public._respond(
  p_share_code text, p_user uuid, p_guest_hash text, p_name text, p_value text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  pl plans := public._open_plan(p_share_code);
  v uuid;
begin
  if p_value not in ('yes', 'interested', 'maybe', 'no') then
    raise exception 'answer going, interested, maybe or can''t make it' using errcode = '22023';
  end if;
  -- A block either way keeps people out of each other's plans, whatever link they hold.
  if p_user is not null and p_user <> pl.creator_id and public.blocked_pair(p_user, pl.creator_id) then
    raise exception 'plan not found' using errcode = 'P0002';
  end if;
  v := public._plan_voter(pl, p_user, p_guest_hash, p_name);
  insert into plan_responses (voter_id, plan_id, value) values (v, pl.id, p_value)
  on conflict (voter_id) do update set value = excluded.value, updated_at = now();
  return v;
end $$;

-- Options for a group decision.
create table public.plan_choices (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans on delete cascade,
  position int not null check (position between 1 and 6),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  place_id uuid references public.places on delete set null,
  created_at timestamptz not null default now(),
  unique (plan_id, position)
);
create table public.plan_choice_votes (
  choice_id uuid not null references public.plan_choices on delete cascade,
  voter_id uuid not null references public.plan_voters on delete cascade,
  plan_id uuid not null references public.plans on delete cascade,
  created_at timestamptz not null default now(),
  primary key (choice_id, voter_id)
);
create index plan_choices_plan_idx on public.plan_choices (plan_id);
create index plan_choice_votes_plan_idx on public.plan_choice_votes (plan_id);

alter table public.plan_choices enable row level security;
alter table public.plan_choice_votes enable row level security;
create policy plan_choices_select on public.plan_choices for select to authenticated
  using (public.is_plan_participant(plan_id));
create policy plan_choice_votes_select on public.plan_choice_votes for select to authenticated
  using (public.is_plan_participant(plan_id));
create trigger plan_choices_no_profanity before insert or update on public.plan_choices
  for each row execute function public.reject_profanity('label');
-- Writes go through the functions below only.
grant select on public.plan_choices, public.plan_choice_votes to authenticated;
grant select, insert, update, delete on public.plan_choices, public.plan_choice_votes to service_role;

-- create_timeline_plan gains a kind and options, and no longer sets a 24-hour deadline.
drop function if exists public.create_timeline_plan(text, timestamptz, int, uuid, uuid[], jsonb, text);
create function public.create_timeline_plan(
  p_title text,
  p_vote_deadline timestamptz,
  p_budget_max int,
  p_group_id uuid,
  p_invitee_ids uuid[],
  p_stops jsonb,
  p_guest_list_mode text default 'creator',
  p_kind text default 'scheduled',
  p_choices jsonb default null
) returns table (id uuid, share_code text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  n int := jsonb_array_length(coalesce(p_stops, '[]'::jsonb));
  nc int := jsonb_array_length(coalesce(p_choices, '[]'::jsonb));
  new_id uuid;
  code text;
  s record;
  c record;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not exists (select 1 from profiles where profiles.id = me) then
    raise exception 'finish setting up your profile first' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 60 then
    raise exception 'a title is 1 to 60 characters' using errcode = '22023';
  end if;
  if coalesce(p_kind, 'scheduled') not in ('spontaneous', 'scheduled', 'decide') then
    raise exception 'unknown kind of plan' using errcode = '22023';
  end if;
  if p_group_id is not null and not public.is_group_member(p_group_id) then
    raise exception 'not your group' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(coalesce(p_invitee_ids, '{}')) as i(uid)
             where not public.are_friends(me, i.uid)) then
    raise exception 'you can only invite friends' using errcode = '42501';
  end if;
  if coalesce(p_guest_list_mode, 'creator') not in ('creator', 'vote') then
    raise exception 'unknown guest list mode' using errcode = '22023';
  end if;
  if p_budget_max is not null and p_budget_max not between 0 and 5 then
    raise exception 'unknown budget' using errcode = '22023';
  end if;
  if n < 1 or n > 8 then
    raise exception 'a plan needs 1 to 8 stops' using errcode = '22023';
  end if;
  if p_vote_deadline is not null and p_vote_deadline < now() then
    raise exception 'the deadline has to be in the future' using errcode = '22023';
  end if;
  if coalesce(p_kind, 'scheduled') = 'decide' and nc not between 2 and 6 then
    raise exception 'a group decision needs 2 to 6 options' using errcode = '22023';
  end if;
  if coalesce(p_kind, 'scheduled') <> 'decide' and nc > 0 then
    raise exception 'only a group decision has options' using errcode = '22023';
  end if;
  if (select count(*) from plans where creator_id = me and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That’s a lot of plans. Try again in a bit.' using errcode = '54000';
  end if;

  code := public.new_share_code();
  insert into plans (creator_id, group_id, title, vote_deadline, budget_max, share_code,
                     guest_list_mode, kind)
  values (me, p_group_id, btrim(p_title), p_vote_deadline, p_budget_max, code,
          coalesce(p_guest_list_mode, 'creator'), coalesce(p_kind, 'scheduled'))
  returning plans.id into new_id;

  for s in select value, ordinality from jsonb_array_elements(p_stops) with ordinality loop
    perform public._insert_stop(new_id, s.ordinality::int, public._clean_stop(s.value));
  end loop;
  perform public._sync_plan_start(new_id);

  for c in select value, ordinality from jsonb_array_elements(coalesce(p_choices, '[]'::jsonb)) with ordinality loop
    insert into plan_choices (plan_id, position, label, place_id)
    values (new_id, c.ordinality::int, btrim(c.value ->> 'label'),
            (select pl.id from places pl
             where pl.id = nullif(c.value ->> 'place_id', '')::uuid and pl.status = 'active'));
  end loop;

  insert into plan_invitees (plan_id, user_id)
  select new_id, uid from unnest(coalesce(p_invitee_ids, '{}')) as uid
  on conflict do nothing;

  -- The organiser is going.
  perform public._respond(code, me, null, null, 'yes');

  return query select new_id, code;
end $$;

-- Vote for one or more options (approval voting): signed-in people in the plan.
create or replace function public.vote_plan_choice(p_choice uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  ch plan_choices;
  pl plans;
  v uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into ch from plan_choices where id = p_choice;
  if not found or not public.is_plan_participant(ch.plan_id) then
    raise exception 'option not found' using errcode = 'P0002';
  end if;
  select * into pl from plans where id = ch.plan_id;
  if pl.status <> 'voting' then
    raise exception 'this plan is already decided' using errcode = '22023';
  end if;
  if public.blocked_pair(auth.uid(), pl.creator_id) and auth.uid() <> pl.creator_id then
    raise exception 'option not found' using errcode = 'P0002';
  end if;
  v := public._plan_voter(pl, auth.uid(), null, null);
  if p_on then
    insert into plan_choice_votes (choice_id, voter_id, plan_id) values (p_choice, v, pl.id)
    on conflict do nothing;
  else
    delete from plan_choice_votes where choice_id = p_choice and voter_id = v;
  end if;
end $$;

-- Organiser: pick the option. It becomes the first stop and the plan is confirmed.
create or replace function public.pick_plan_choice(p_choice uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  ch plan_choices;
  pl plans;
  place places;
  first_stop uuid;
begin
  select * into ch from plan_choices where id = p_choice;
  if not found then raise exception 'option not found' using errcode = 'P0002'; end if;
  select * into pl from plans where id = ch.plan_id;
  if pl.creator_id is distinct from auth.uid() then
    raise exception 'only the organiser can decide' using errcode = '42501';
  end if;
  if pl.status <> 'voting' then
    raise exception 'this plan is already decided' using errcode = '22023';
  end if;
  select * into place from places where id = ch.place_id;
  select id into first_stop from plan_stops where plan_id = pl.id order by position limit 1;
  update plan_stops set
    name = left(coalesce(place.name, ch.label), 80),
    place_id = place.id,
    address = place.address,
    lat = place.lat,
    lng = place.lng
  where id = first_stop;
  update plans set status = 'locked', locked_at = now() where id = pl.id;
end $$;

-- Organiser: archive or bring back. Archived plans leave the main lists; nothing is deleted.
create or replace function public.archive_plan(p_plan uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update plans set archived_at = case when p_archived then now() end
  where id = p_plan and creator_id = auth.uid();
  if not found then raise exception 'only the organiser can archive a plan' using errcode = '42501'; end if;
end $$;

-- Organiser: move or clear the answer deadline (null = open until confirmed).
create or replace function public.set_plan_deadline(p_plan uuid, p_deadline timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_deadline is not null and p_deadline < now() then
    raise exception 'the deadline has to be in the future' using errcode = '22023';
  end if;
  update plans set vote_deadline = p_deadline
  where id = p_plan and creator_id = auth.uid() and status = 'voting';
  if not found then raise exception 'only the organiser can change the deadline' using errcode = '42501'; end if;
end $$;

-- The timeline JSON gains the kind, archive date and options (names and counts, never ids of people).
create or replace function public._plan_json(p_plan uuid, p_me uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'share_code', p.share_code,
    'title', p.title,
    'kind', p.kind,
    'archived_at', p.archived_at,
    'starts_at', p.starts_at,
    'vote_deadline', p.vote_deadline,
    'created_at', p.created_at,
    'status', p.status,
    'budget_max', p.budget_max,
    'creator_name', c.display_name,
    'stops', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'position', s.position, 'starts_at', s.starts_at, 'place_id', s.place_id,
        'name', s.name, 'address', s.address, 'lat', s.lat, 'lng', s.lng, 'note', s.note,
        'category', pl.category, 'nearest_mrt', pl.nearest_mrt, 'mrt_name', m.name,
        'walk_minutes', pl.walk_minutes, 'photo_path', pl.photo_path
      ) order by s.position)
      from plan_stops s
      left join places pl on pl.id = s.place_id
      left join mrt_stations m on m.code = pl.nearest_mrt
      where s.plan_id = p.id), '[]'::jsonb),
    'responses', coalesce((
      select jsonb_agg(jsonb_build_object('name', pv.display_name, 'value', r.value,
        'at', r.created_at, 'is_guest', pv.user_id is null, 'is_me', pv.id = p_me)
        order by r.created_at)
      from plan_responses r join plan_voters pv on pv.id = r.voter_id
      where r.plan_id = p.id), '[]'::jsonb),
    'choices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ch.id, 'position', ch.position, 'label', ch.label, 'place_id', ch.place_id,
        'votes', (select count(*) from plan_choice_votes cv where cv.choice_id = ch.id),
        'voter_names', (select coalesce(jsonb_agg(pv.display_name order by cv.created_at), '[]'::jsonb)
                        from plan_choice_votes cv join plan_voters pv on pv.id = cv.voter_id
                        where cv.choice_id = ch.id),
        'mine', exists (select 1 from plan_choice_votes cv where cv.choice_id = ch.id and cv.voter_id = p_me)
      ) order by ch.position)
      from plan_choices ch where ch.plan_id = p.id), '[]'::jsonb),
    'suggestions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sg.id, 'kind', sg.kind, 'stop_id', sg.stop_id, 'proposed', sg.proposed,
        'note', sg.note, 'status', sg.status, 'created_at', sg.created_at,
        'author_name', coalesce(a.display_name, 'Someone'),
        'is_mine', sg.author_id = p_me,
        'agree', (select count(*) from plan_suggestion_votes v where v.suggestion_id = sg.id and v.agree),
        'disagree', (select count(*) from plan_suggestion_votes v where v.suggestion_id = sg.id and not v.agree),
        'my_vote', (select v.agree from plan_suggestion_votes v
                    where v.suggestion_id = sg.id and v.voter_id = p_me)
      ) order by sg.created_at)
      from plan_suggestions sg left join plan_voters a on a.id = sg.author_id
      where sg.plan_id = p.id), '[]'::jsonb),
    'my_name', (select display_name from plan_voters where id = p_me),
    'my_response', (select r.value from plan_responses r where r.voter_id = p_me)
  )
  from plans p join profiles c on c.id = p.creator_id
  where p.id = p_plan;
$$;

revoke execute on function public.create_timeline_plan(text, timestamptz, int, uuid, uuid[], jsonb, text, text, jsonb),
  public.vote_plan_choice(uuid, boolean), public.pick_plan_choice(uuid),
  public.archive_plan(uuid, boolean), public.set_plan_deadline(uuid, timestamptz)
  from public, anon;
grant execute on function public.create_timeline_plan(text, timestamptz, int, uuid, uuid[], jsonb, text, text, jsonb),
  public.vote_plan_choice(uuid, boolean), public.pick_plan_choice(uuid),
  public.archive_plan(uuid, boolean), public.set_plan_deadline(uuid, timestamptz)
  to authenticated, service_role;
grant execute on function public._respond(text, uuid, text, text, text),
  public._plan_json(uuid, uuid) to service_role;

-- Account reports and the moderation log -------------------------------------------------------
create table public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles on delete set null default auth.uid(),
  reported_id uuid not null references public.profiles on delete cascade,
  reason text not null check (reason in ('harassment', 'spam', 'unsafe', 'impersonation', 'underage', 'other')),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  check (reporter_id is distinct from reported_id)
);
create index user_reports_open_idx on public.user_reports (created_at) where status = 'open';

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles on delete set null,
  report_id uuid references public.user_reports on delete set null,
  target_id uuid references public.profiles on delete set null,
  action text not null check (action in ('dismissed', 'warned', 'content_removed', 'escalated', 'note')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);

alter table public.user_reports enable row level security;
alter table public.moderation_actions enable row level security;
-- Nobody reads reports through the API except admins (through the functions below).
create policy user_reports_admin_select on public.user_reports for select to authenticated
  using (public.is_admin());
create policy moderation_actions_admin_select on public.moderation_actions for select to authenticated
  using (public.is_admin());
grant select on public.user_reports, public.moderation_actions to authenticated;
grant select, insert, update, delete on public.user_reports, public.moderation_actions to service_role;

create or replace function public.report_user(p_user uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_user = me then raise exception 'you can''t report yourself' using errcode = '22023'; end if;
  if not exists (select 1 from profiles where id = p_user) then
    raise exception 'account not found' using errcode = 'P0002';
  end if;
  if (select count(*) from user_reports where reporter_id = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'That’s a lot of reports today. Try again tomorrow.' using errcode = '54000';
  end if;
  insert into user_reports (reporter_id, reported_id, reason, note)
  values (me, p_user, p_reason, nullif(btrim(coalesce(p_note, '')), ''));
end $$;

-- Admins: open reports with the reported account's public details (never the reporter's).
create or replace function public.admin_user_reports(p_status text default 'open')
returns table (id uuid, reported_id uuid, reported_username text, reported_name text,
               reason text, note text, status text, created_at timestamptz, earlier_reports bigint)
language sql stable security definer set search_path = public as $$
  select r.id, r.reported_id, p.username::text, p.display_name, r.reason, r.note, r.status, r.created_at,
    (select count(*) from user_reports o where o.reported_id = r.reported_id and o.id <> r.id)
  from user_reports r join profiles p on p.id = r.reported_id
  where public.is_admin() and r.status = coalesce(p_status, 'open')
  order by r.created_at
  limit 200;
$$;

create or replace function public.admin_resolve_user_report(p_report uuid, p_action text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r user_reports;
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  select * into r from user_reports where id = p_report;
  if not found then raise exception 'report not found' using errcode = 'P0002'; end if;
  insert into moderation_actions (admin_id, report_id, target_id, action, note)
  values (auth.uid(), r.id, r.reported_id, p_action, nullif(btrim(coalesce(p_note, '')), ''));
  if p_action <> 'note' then
    update user_reports set status = 'resolved' where id = r.id;
  end if;
end $$;

revoke execute on function public.report_user(uuid, text, text), public.admin_user_reports(text),
  public.admin_resolve_user_report(uuid, text, text) from public, anon;
grant execute on function public.report_user(uuid, text, text), public.admin_user_reports(text),
  public.admin_resolve_user_report(uuid, text, text) to authenticated, service_role;

-- Privacy by default ---------------------------------------------------------------------------
alter table public.profiles alter column hearts_visibility set default 'private';

-- A confirmed plan can be called off too (it was only possible while answers were open).
create or replace function public.cancel_plan(p_plan uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_plan_creator(p_plan) then
    raise exception 'only the creator can cancel this plan' using errcode = '42501';
  end if;
  update plans set status = 'cancelled' where id = p_plan and status in ('voting', 'locked');
end;
$$;

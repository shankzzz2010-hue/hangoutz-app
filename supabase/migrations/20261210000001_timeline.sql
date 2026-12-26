-- Round 3: a plan is an editable timeline.
--
--   plan_stops            the timeline: each stop has a time, a place (catalogue place or any
--                         Singapore location from OneMap) and a note.
--   plan_responses        each person's answer to the plan: yes or no.
--   plan_suggestions      anyone who answered can suggest a change (edit, add or remove a stop).
--   plan_suggestion_votes agree / disagree. More than half of the people who answered must
--                         agree for a change to apply; it applies automatically.
--
-- People are plan_voters rows, so app users and web-link guests take part the same way.
-- Place-option voting (plan_options / votes) is no longer used by the app; the tables stay so
-- older plans keep their history.

-- A confirmed plan no longer needs a single winning place.
alter table public.plans drop constraint if exists plans_check;

create table public.plan_stops (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans on delete cascade,
  position int not null,
  starts_at timestamptz,
  place_id uuid references public.places on delete set null,
  -- Shown name and address: the catalogue place's, or a OneMap result's (open data).
  name text not null check (char_length(btrim(name)) between 1 and 80),
  address text check (address is null or char_length(address) <= 200),
  lat double precision check (lat is null or lat between 1.15 and 1.48),
  lng double precision check (lng is null or lng between 103.6 and 104.1),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);
create index plan_stops_plan_idx on public.plan_stops (plan_id, position);

create table public.plan_responses (
  voter_id uuid primary key references public.plan_voters on delete cascade,
  plan_id uuid not null references public.plans on delete cascade,
  value text not null check (value in ('yes', 'no')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index plan_responses_plan_idx on public.plan_responses (plan_id);

create table public.plan_suggestions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans on delete cascade,
  author_id uuid references public.plan_voters on delete set null,
  kind text not null check (kind in ('edit', 'add', 'remove')),
  stop_id uuid references public.plan_stops on delete set null,
  -- edit: only the fields that change ({starts_at?, location?, note?}); add: a whole stop.
  proposed jsonb,
  note text check (note is null or char_length(note) <= 200),
  status text not null default 'open' check (status in ('open', 'applied', 'rejected', 'closed')),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index plan_suggestions_plan_idx on public.plan_suggestions (plan_id, created_at);

create table public.plan_suggestion_votes (
  suggestion_id uuid references public.plan_suggestions on delete cascade,
  voter_id uuid references public.plan_voters on delete cascade,
  agree boolean not null,
  created_at timestamptz not null default now(),
  primary key (suggestion_id, voter_id)
);

-- RLS: the people in a plan read it; every write goes through the functions below.
alter table public.plan_stops enable row level security;
alter table public.plan_responses enable row level security;
alter table public.plan_suggestions enable row level security;
alter table public.plan_suggestion_votes enable row level security;
create policy plan_stops_select on public.plan_stops for select to authenticated
  using (public.is_plan_participant(plan_id));
create policy plan_responses_select on public.plan_responses for select to authenticated
  using (public.is_plan_participant(plan_id));
create policy plan_suggestions_select on public.plan_suggestions for select to authenticated
  using (public.is_plan_participant(plan_id));
create policy plan_suggestion_votes_select on public.plan_suggestion_votes for select to authenticated
  using (exists (select 1 from plan_suggestions s
                 where s.id = suggestion_id and public.is_plan_participant(s.plan_id)));
revoke insert, update, delete on public.plan_stops, public.plan_responses,
  public.plan_suggestions, public.plan_suggestion_votes from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.plan_stops, public.plan_responses,
      public.plan_suggestions, public.plan_suggestion_votes;
  end if;
end $$;

-- Helpers --------------------------------------------------------------------------------------

-- Checks and normalises one stop ({starts_at?, location: {place_id?|name, address?, lat?, lng?},
-- note?}). A catalogue place overrides the name, address and coordinates sent by the client.
create or replace function public._clean_stop(s jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  loc jsonb := s -> 'location';
  pl places;
  nm text;
  addr text;
  la double precision;
  ln double precision;
  t timestamptz;
  nt text := nullif(btrim(coalesce(s ->> 'note', '')), '');
begin
  if jsonb_typeof(s) <> 'object' or jsonb_typeof(loc) <> 'object' then
    raise exception 'each stop needs a place' using errcode = '22023';
  end if;
  begin
    t := nullif(s ->> 'starts_at', '')::timestamptz;
  exception when others then
    raise exception 'that time is not valid' using errcode = '22023';
  end;
  if nullif(loc ->> 'place_id', '') is not null then
    select * into pl from places where id = (loc ->> 'place_id')::uuid and status = 'active';
    if not found then raise exception 'that place is not available' using errcode = '22023'; end if;
    nm := pl.name; addr := pl.address; la := pl.lat; ln := pl.lng;
  else
    nm := btrim(coalesce(loc ->> 'name', ''));
    addr := nullif(btrim(coalesce(loc ->> 'address', '')), '');
    la := nullif(loc ->> 'lat', '')::double precision;
    ln := nullif(loc ->> 'lng', '')::double precision;
    if char_length(nm) not between 1 and 80 then
      raise exception 'a place name must be 1 to 80 characters' using errcode = '22023';
    end if;
    if (la is null) <> (ln is null)
       or (la is not null and (la not between 1.15 and 1.48 or ln not between 103.6 and 104.1)) then
      raise exception 'that location is not in Singapore' using errcode = '22023';
    end if;
  end if;
  if char_length(coalesce(nt, '')) > 200 then
    raise exception 'notes are up to 200 characters' using errcode = '22023';
  end if;
  return jsonb_build_object('starts_at', t, 'place_id', pl.id, 'name', nm, 'address', addr,
                            'lat', la, 'lng', ln, 'note', nt);
end $$;

-- Keeps plans.starts_at equal to the earliest stop time (lists and reminders use it).
create or replace function public._sync_plan_start(p_plan uuid)
returns void language sql security definer set search_path = public as $$
  update plans set starts_at = (select min(starts_at) from plan_stops where plan_id = p_plan)
  where id = p_plan;
$$;

create or replace function public._insert_stop(p_plan uuid, p_pos int, c jsonb)
returns uuid language sql security definer set search_path = public as $$
  insert into plan_stops (plan_id, position, starts_at, place_id, name, address, lat, lng, note)
  values (p_plan, p_pos, (c ->> 'starts_at')::timestamptz, (c ->> 'place_id')::uuid, c ->> 'name',
          c ->> 'address', (c ->> 'lat')::double precision, (c ->> 'lng')::double precision,
          c ->> 'note')
  returning id;
$$;

-- The plan behind a share code, open for answers (not cancelled).
create or replace function public._open_plan(p_share_code text)
returns plans language plpgsql stable security definer set search_path = public as $$
declare pl plans;
begin
  select * into pl from plans where share_code = p_share_code;
  if not found or pl.status = 'cancelled' then
    raise exception 'plan not found' using errcode = 'P0002';
  end if;
  return pl;
end $$;

-- Finds or creates the person (app user or web guest) in a plan.
create or replace function public._plan_voter(
  pl plans, p_user uuid, p_guest_hash text, p_name text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v uuid;
  nm text := btrim(coalesce(p_name, ''));
begin
  if p_user is not null then
    select id into v from plan_voters where plan_id = pl.id and user_id = p_user;
    if v is null then
      if char_length(nm) not between 1 and 30 then
        select display_name into nm from profiles where id = p_user;
      end if;
      insert into plan_voters (plan_id, user_id, display_name) values (pl.id, p_user, nm)
        returning id into v;
    end if;
    return v;
  end if;
  if p_guest_hash is null or p_guest_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid guest token' using errcode = '22023';
  end if;
  select id into v from plan_voters where plan_id = pl.id and guest_token_hash = p_guest_hash;
  if v is not null then
    if char_length(nm) between 1 and 30 then
      update plan_voters set display_name = nm where id = v;
    end if;
    return v;
  end if;
  if char_length(nm) not between 1 and 30 then
    raise exception 'name must be 1 to 30 characters' using errcode = '22023';
  end if;
  insert into plan_voters (plan_id, guest_token_hash, display_name)
    values (pl.id, p_guest_hash, nm) returning id into v;
  return v;
end $$;

-- Someone who has answered yes or no (only they suggest and decide changes).
create or replace function public._responder(pl plans, p_user uuid, p_guest_hash text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select pv.id into v from plan_voters pv join plan_responses r on r.voter_id = pv.id
  where pv.plan_id = pl.id
    and ((p_user is not null and pv.user_id = p_user)
      or (p_user is null and p_guest_hash is not null and pv.guest_token_hash = p_guest_hash));
  if v is null then
    raise exception 'Say if you’re in or out first' using errcode = '42501';
  end if;
  return v;
end $$;

create or replace function public._check_changes_open(pl plans)
returns void language plpgsql stable as $$
begin
  if pl.status <> 'voting' then
    raise exception 'this plan is confirmed, so it can’t be changed' using errcode = '22023';
  end if;
  if pl.vote_deadline is not null and pl.vote_deadline < now() then
    raise exception 'suggestions have closed for this plan' using errcode = '22023';
  end if;
end $$;

-- Majority rule. Electorate = everyone who answered (yes or no). Applies when more than half
-- agree; rejected once that can no longer happen.
create or replace function public._settle_suggestion(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  s plan_suggestions;
  electorate int;
  need int;
  yes int;
  no int;
  c jsonb;
  st plan_stops;
  pos int;
begin
  select * into s from plan_suggestions where id = p_id for update;
  if s.status <> 'open' then return s.status; end if;
  select count(*) into electorate from plan_responses where plan_id = s.plan_id;
  need := electorate / 2 + 1;
  select count(*) filter (where agree), count(*) filter (where not agree)
    into yes, no from plan_suggestion_votes where suggestion_id = p_id;

  if yes >= need then
    if s.kind = 'add' then
      c := public._clean_stop(s.proposed);
      pos := coalesce((s.proposed ->> 'position')::int,
                      (select coalesce(max(position), 0) + 1 from plan_stops where plan_id = s.plan_id));
      update plan_stops set position = position + 1 where plan_id = s.plan_id and position >= pos;
      perform public._insert_stop(s.plan_id, pos, c);
    else
      select * into st from plan_stops where id = s.stop_id and plan_id = s.plan_id;
      if not found then
        update plan_suggestions set status = 'closed', settled_at = now() where id = p_id;
        return 'closed';
      end if;
      if s.kind = 'remove' then
        if (select count(*) from plan_stops where plan_id = s.plan_id) <= 1 then
          update plan_suggestions set status = 'closed', settled_at = now() where id = p_id;
          return 'closed';
        end if;
        delete from plan_stops where id = st.id;
        update plan_suggestions set status = 'closed', settled_at = now()
          where stop_id = st.id and status = 'open' and id <> p_id;
      else
        -- Merge the changed fields over the current stop, then re-validate the whole stop.
        c := public._clean_stop(jsonb_build_object(
          'starts_at', case when s.proposed ? 'starts_at' then s.proposed -> 'starts_at'
                            else to_jsonb(st.starts_at) end,
          'location', case when s.proposed ? 'location' then s.proposed -> 'location'
                           else jsonb_build_object('place_id', st.place_id, 'name', st.name,
                             'address', st.address, 'lat', st.lat, 'lng', st.lng) end,
          'note', case when s.proposed ? 'note' then s.proposed -> 'note' else to_jsonb(st.note) end));
        update plan_stops set starts_at = (c ->> 'starts_at')::timestamptz,
          place_id = (c ->> 'place_id')::uuid, name = c ->> 'name', address = c ->> 'address',
          lat = (c ->> 'lat')::double precision, lng = (c ->> 'lng')::double precision,
          note = c ->> 'note'
        where id = st.id;
      end if;
    end if;
    perform public._sync_plan_start(s.plan_id);
    update plan_suggestions set status = 'applied', settled_at = now() where id = p_id;
    return 'applied';
  elsif no > electorate - need then
    update plan_suggestions set status = 'rejected', settled_at = now() where id = p_id;
    return 'rejected';
  end if;
  return 'open';
end $$;

-- Actions (shared by app users and guests) -------------------------------------------------------

create or replace function public._respond(
  p_share_code text, p_user uuid, p_guest_hash text, p_name text, p_value text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  pl plans := public._open_plan(p_share_code);
  v uuid;
begin
  if p_value not in ('yes', 'no') then
    raise exception 'answer yes or no' using errcode = '22023';
  end if;
  v := public._plan_voter(pl, p_user, p_guest_hash, p_name);
  insert into plan_responses (voter_id, plan_id, value) values (v, pl.id, p_value)
  on conflict (voter_id) do update set value = excluded.value, updated_at = now();
  return v;
end $$;

create or replace function public._suggest(
  p_share_code text, p_user uuid, p_guest_hash text,
  p_kind text, p_stop uuid, p_proposed jsonb, p_note text
) returns table (id uuid, status text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  pl plans := public._open_plan(p_share_code);
  author uuid;
  sid uuid;
  prop jsonb := p_proposed;
begin
  perform public._check_changes_open(pl);
  author := public._responder(pl, p_user, p_guest_hash);
  if (select count(*) from plan_suggestions s
      where s.author_id = author and s.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That’s a lot of suggestions. Try again in a bit.' using errcode = '54000';
  end if;
  if char_length(coalesce(p_note, '')) > 200 then
    raise exception 'notes are up to 200 characters' using errcode = '22023';
  end if;

  if p_kind = 'add' then
    if (select count(*) from plan_stops where plan_id = pl.id) >= 8 then
      raise exception 'a plan has at most 8 stops' using errcode = '22023';
    end if;
    prop := public._clean_stop(p_proposed)
      || jsonb_build_object('location', p_proposed -> 'location')
      || case when p_proposed ? 'position' then jsonb_build_object('position', (p_proposed ->> 'position')::int)
              else '{}'::jsonb end;
  elsif p_kind in ('edit', 'remove') then
    if not exists (select 1 from plan_stops where plan_stops.id = p_stop and plan_id = pl.id) then
      raise exception 'that stop is not in this plan' using errcode = '22023';
    end if;
    if p_kind = 'remove' then
      if (select count(*) from plan_stops where plan_id = pl.id) <= 1 then
        raise exception 'a plan needs at least one stop' using errcode = '22023';
      end if;
      prop := null;
    else
      if jsonb_typeof(p_proposed) <> 'object'
         or not (p_proposed ?| array['starts_at', 'location', 'note']) then
        raise exception 'change the time, place or note' using errcode = '22023';
      end if;
      -- Validate now so a bad edit fails for the author, not when the majority agrees.
      perform public._clean_stop(jsonb_build_object(
        'starts_at', p_proposed -> 'starts_at',
        'location', coalesce(p_proposed -> 'location', '{"name": "x"}'::jsonb),
        'note', p_proposed -> 'note'));
      prop := p_proposed - array(select k from jsonb_object_keys(p_proposed) k
                                 where k not in ('starts_at', 'location', 'note'));
    end if;
  else
    raise exception 'unknown change' using errcode = '22023';
  end if;

  insert into plan_suggestions (plan_id, author_id, kind, stop_id, proposed, note)
  values (pl.id, author, p_kind, case when p_kind = 'add' then null else p_stop end, prop,
          nullif(btrim(coalesce(p_note, '')), ''))
  returning plan_suggestions.id into sid;
  insert into plan_suggestion_votes (suggestion_id, voter_id, agree) values (sid, author, true);
  return query select sid, public._settle_suggestion(sid);
end $$;

create or replace function public._vote_suggestion(
  p_suggestion uuid, p_user uuid, p_guest_hash text, p_agree boolean
) returns text language plpgsql security definer set search_path = public as $$
declare
  s plan_suggestions;
  pl plans;
  v uuid;
begin
  select * into s from plan_suggestions where id = p_suggestion;
  if not found then raise exception 'suggestion not found' using errcode = 'P0002'; end if;
  select * into pl from plans where id = s.plan_id;
  perform public._check_changes_open(pl);
  if s.status <> 'open' then return s.status; end if;
  v := public._responder(pl, p_user, p_guest_hash);
  insert into plan_suggestion_votes (suggestion_id, voter_id, agree) values (s.id, v, p_agree)
  on conflict (suggestion_id, voter_id) do update set agree = excluded.agree;
  return public._settle_suggestion(s.id);
end $$;

-- Signed-in wrappers ---------------------------------------------------------------------------

create or replace function public.respond_to_plan(p_share_code text, p_value text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  perform public._respond(p_share_code, auth.uid(), null, null, p_value);
end $$;

create or replace function public.suggest_plan_change(
  p_share_code text, p_kind text, p_stop uuid, p_proposed jsonb, p_note text
) returns text language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into r from public._suggest(p_share_code, auth.uid(), null, p_kind, p_stop, p_proposed, p_note);
  return r.status;
end $$;

create or replace function public.vote_plan_suggestion(p_suggestion uuid, p_agree boolean)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  return public._vote_suggestion(p_suggestion, auth.uid(), null, p_agree);
end $$;

-- Creator: confirm (freezes the timeline) ------------------------------------------------------
create or replace function public.confirm_plan(p_plan uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_plan_creator(p_plan) then
    raise exception 'only the organiser can confirm' using errcode = '42501';
  end if;
  update plans set status = 'locked', locked_at = now() where id = p_plan and status = 'voting';
  update plan_suggestions set status = 'closed', settled_at = now()
    where plan_id = p_plan and status = 'open';
end $$;

-- Create a plan from a timeline ------------------------------------------------------------------
create or replace function public.create_timeline_plan(
  p_title text,
  p_vote_deadline timestamptz,
  p_budget_max int,
  p_group_id uuid,
  p_invitee_ids uuid[],
  p_stops jsonb,
  p_guest_list_mode text default 'creator'
) returns table (id uuid, share_code text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  n int := jsonb_array_length(coalesce(p_stops, '[]'::jsonb));
  new_id uuid;
  code text;
  s record;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not exists (select 1 from profiles where profiles.id = me) then
    raise exception 'finish setting up your profile first' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 60 then
    raise exception 'a title is 1 to 60 characters' using errcode = '22023';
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
  if p_budget_max is not null and p_budget_max not between 0 and 4 then
    raise exception 'unknown budget' using errcode = '22023';
  end if;
  if n < 1 or n > 8 then
    raise exception 'a plan needs 1 to 8 stops' using errcode = '22023';
  end if;
  if p_vote_deadline is not null and p_vote_deadline < now() then
    raise exception 'the deadline has to be in the future' using errcode = '22023';
  end if;

  code := public.new_share_code();
  insert into plans (creator_id, group_id, title, vote_deadline, budget_max, share_code,
                     guest_list_mode)
  values (me, p_group_id, btrim(p_title), coalesce(p_vote_deadline, now() + interval '24 hours'),
          p_budget_max, code, coalesce(p_guest_list_mode, 'creator'))
  returning plans.id into new_id;

  for s in select value, ordinality from jsonb_array_elements(p_stops) with ordinality loop
    perform public._insert_stop(new_id, s.ordinality::int, public._clean_stop(s.value));
  end loop;
  perform public._sync_plan_start(new_id);

  insert into plan_invitees (plan_id, user_id)
  select new_id, uid from unnest(coalesce(p_invitee_ids, '{}')) as uid
  on conflict do nothing;

  -- The organiser is in.
  perform public._respond(code, me, null, null, 'yes');

  return query select new_id, code;
end $$;

-- The timeline, answers and suggestions as JSON, from the point of view of voter `p_me` (may be
-- null). Names only, never people's ids. Shared by the web page and the app.
create or replace function public._plan_json(p_plan uuid, p_me uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'share_code', p.share_code,
    'title', p.title,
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

-- Web page read, by share code (service role only, through get-plan-public).
create or replace function public.get_plan_public(p_share_code text, p_guest_hash text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select public._plan_json(p.id, (
    select pv.id from plan_voters pv
    where pv.plan_id = p.id and p_guest_hash is not null and pv.guest_token_hash = p_guest_hash))
  from plans p
  where p.share_code = p_share_code and p.status <> 'cancelled';
$$;

-- App read: the same, for someone in the plan.
create or replace function public.get_plan_timeline(p_plan uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public._plan_json(p_plan, (
    select pv.id from plan_voters pv where pv.plan_id = p_plan and pv.user_id = auth.uid()))
  where public.is_plan_participant(p_plan);
$$;

-- Guest wrappers (called by the cast-vote edge function with the service role only) ------------
create or replace function public.respond_as_guest(
  p_share_code text, p_guest_hash text, p_name text, p_value text
) returns uuid language sql security definer set search_path = public as $$
  select public._respond(p_share_code, null, p_guest_hash, p_name, p_value);
$$;
create or replace function public.suggest_as_guest(
  p_share_code text, p_guest_hash text, p_kind text, p_stop uuid, p_proposed jsonb, p_note text
) returns text language sql security definer set search_path = public as $$
  select status from public._suggest(p_share_code, null, p_guest_hash, p_kind, p_stop, p_proposed, p_note);
$$;
create or replace function public.vote_suggestion_as_guest(
  p_share_code text, p_guest_hash text, p_suggestion uuid, p_agree boolean
) returns text language plpgsql security definer set search_path = public as $$
begin
  -- The suggestion must belong to the plan the guest has the link for.
  if not exists (select 1 from plan_suggestions s join plans p on p.id = s.plan_id
                 where s.id = p_suggestion and p.share_code = p_share_code) then
    raise exception 'suggestion not found' using errcode = 'P0002';
  end if;
  return public._vote_suggestion(p_suggestion, null, p_guest_hash, p_agree);
end $$;

-- Grants ------------------------------------------------------------------------------------------
revoke execute on function public._clean_stop(jsonb), public._sync_plan_start(uuid),
  public._insert_stop(uuid, int, jsonb), public._open_plan(text),
  public._plan_voter(plans, uuid, text, text), public._responder(plans, uuid, text),
  public._check_changes_open(plans), public._settle_suggestion(uuid),
  public._respond(text, uuid, text, text, text),
  public._suggest(text, uuid, text, text, uuid, jsonb, text),
  public._vote_suggestion(uuid, uuid, text, boolean),
  public.respond_as_guest(text, text, text, text),
  public.suggest_as_guest(text, text, text, uuid, jsonb, text),
  public.vote_suggestion_as_guest(text, text, uuid, boolean),
  public.respond_to_plan(text, text),
  public.suggest_plan_change(text, text, uuid, jsonb, text),
  public.vote_plan_suggestion(uuid, boolean), public.confirm_plan(uuid),
  public.create_timeline_plan(text, timestamptz, int, uuid, uuid[], jsonb, text),
  public._plan_json(uuid, uuid), public.get_plan_timeline(uuid)
  from public, anon, authenticated;
grant execute on function public.respond_to_plan(text, text),
  public.suggest_plan_change(text, text, uuid, jsonb, text),
  public.vote_plan_suggestion(uuid, boolean), public.confirm_plan(uuid),
  public.create_timeline_plan(text, timestamptz, int, uuid, uuid[], jsonb, text),
  public.get_plan_timeline(uuid)
  to authenticated;
grant execute on function public.respond_as_guest(text, text, text, text),
  public.suggest_as_guest(text, text, text, uuid, jsonb, text),
  public.vote_suggestion_as_guest(text, text, uuid, boolean)
  to service_role;

-- Data export: what I answered and suggested.
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_base()
    || jsonb_build_object(
      'interests', (select to_jsonb(interests) from profiles where id = auth.uid()),
      'birth_year', (select birth_year from profile_private where user_id = auth.uid()),
      'plan_answers', (select coalesce(jsonb_agg(jsonb_build_object('plan', p.title, 'answer', r.value)), '[]')
                       from plan_voters pv join plan_responses r on r.voter_id = pv.id
                       join plans p on p.id = pv.plan_id where pv.user_id = auth.uid()),
      'plan_suggestions', (select coalesce(jsonb_agg(jsonb_build_object('plan', p.title, 'kind', s.kind,
                             'note', s.note, 'status', s.status)), '[]')
                           from plan_voters pv join plan_suggestions s on s.author_id = pv.id
                           join plans p on p.id = s.plan_id where pv.user_id = auth.uid()))
  where auth.uid() is not null;
$$;

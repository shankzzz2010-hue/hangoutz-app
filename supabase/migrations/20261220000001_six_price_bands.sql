-- Six budget bands (founder request 2026-12-09): 0 free, 1 $0-10, 2 $10-25, 3 $25-50,
-- 4 $50-75, 5 $75+. Mirrored by PriceBand in packages/shared/src/constants.ts.
alter table public.places drop constraint places_price_band_check;
alter table public.places add constraint places_price_band_check check (price_band between 0 and 5);
alter table public.plans drop constraint plans_budget_max_check;
alter table public.plans add constraint plans_budget_max_check
  check (budget_max is null or budget_max between 0 and 5);

-- Universal Studios is over $75 a day.
update public.places set price_band = 5 where slug = 'universal-studios-singapore';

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
  if p_budget_max is not null and p_budget_max not between 0 and 5 then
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

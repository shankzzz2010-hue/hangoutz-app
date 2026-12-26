-- RPCs. Each SECURITY DEFINER function checks auth.uid() itself and has an explicit
-- EXECUTE grant: service-only functions are revoked from public/anon/authenticated, and the
-- RLS tests prove it.

-- Profiles and friends --------------------------------------------------------------------------

create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select p_username ~ '^[a-z0-9_]{3,20}$'
     and not exists (select 1 from profiles where username = p_username::citext);
$$;

-- Exact-username lookup only (no browsing strangers: many users are 13 to 18).
-- Blocked people, in either direction, are never returned.
create or replace function public.search_profiles(p_username text)
returns table (id uuid, username text, display_name text, avatar_url text, relation text)
language sql stable security definer set search_path = public, extensions as $$
  select p.id, p.username::text, p.display_name, p.avatar_url,
    coalesce((
      select case
        when f.status = 'accepted' then 'friends'
        when f.requester_id = auth.uid() then 'requested'
        else 'incoming'
      end
      from friendships f
      where f.status in ('accepted', 'pending')
        and ((f.requester_id = auth.uid() and f.addressee_id = p.id)
          or (f.requester_id = p.id and f.addressee_id = auth.uid()))
      limit 1
    ), 'none')
  from profiles p
  where auth.uid() is not null
    and p.username = lower(btrim(p_username))::citext
    and p.id <> auth.uid()
    and not public.is_blocked_between(auth.uid(), p.id);
$$;

-- Sends a request, or accepts theirs if they already asked you.
create or replace function public.send_friend_request(p_target uuid)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_target = me then raise exception 'cannot friend yourself' using errcode = '22023'; end if;
  if public.is_blocked_between(me, p_target) then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from profiles where id = p_target) then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
  if public.are_friends(me, p_target) then return 'friends'; end if;
  update friendships set status = 'accepted'
    where requester_id = p_target and addressee_id = me and status = 'pending';
  if found then return 'friends'; end if;
  insert into friendships (requester_id, addressee_id, status) values (me, p_target, 'pending')
    on conflict do nothing;
  return 'requested';
end;
$$;

create or replace function public.respond_friend_request(p_requester uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_accept then
    update friendships set status = 'accepted'
      where requester_id = p_requester and addressee_id = auth.uid() and status = 'pending';
  else
    delete from friendships
      where requester_id = p_requester and addressee_id = auth.uid() and status = 'pending';
  end if;
end;
$$;

create or replace function public.remove_friend(p_other uuid)
returns void language sql security definer set search_path = public as $$
  delete from friendships
  where status in ('accepted', 'pending')
    and ((requester_id = auth.uid() and addressee_id = p_other)
      or (requester_id = p_other and addressee_id = auth.uid()));
$$;

-- Blocking ends any friendship, removes them from your groups, and hides you from each other.
create or replace function public.block_user(p_target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or p_target = me then
    raise exception 'invalid block' using errcode = '22023';
  end if;
  delete from friendships
    where (requester_id = me and addressee_id = p_target)
       or (requester_id = p_target and addressee_id = me and status <> 'blocked');
  insert into friendships (requester_id, addressee_id, status) values (me, p_target, 'blocked');
  delete from group_members gm using groups g
    where gm.group_id = g.id
      and ((g.owner_id = me and gm.user_id = p_target) or (g.owner_id = p_target and gm.user_id = me));
end;
$$;

create or replace function public.unblock_user(p_target uuid)
returns void language sql security definer set search_path = public as $$
  delete from friendships
  where requester_id = auth.uid() and addressee_id = p_target and status = 'blocked';
$$;

create or replace function public.list_blocked()
returns table (id uuid, username text, display_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.username::text, p.display_name
  from friendships f join profiles p on p.id = f.addressee_id
  where f.requester_id = auth.uid() and f.status = 'blocked'
  order by p.username;
$$;

-- Plans ---------------------------------------------------------------------------------------

create or replace function public.new_share_code()
returns text language plpgsql volatile set search_path = public, extensions as $$
declare
  alphabet constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  bytes bytea;
  code text;
  b int;
begin
  loop
    bytes := gen_random_bytes(16);
    code := '';
    for i in 0..15 loop
      b := get_byte(bytes, i);
      -- Rejection sampling: 248 = 4 * 62, so every character is equally likely.
      if b < 248 and length(code) < 8 then
        code := code || substr(alphabet, (b % 62) + 1, 1);
      end if;
    end loop;
    if length(code) = 8 and not exists (select 1 from plans where share_code = code) then
      return code;
    end if;
  end loop;
end;
$$;

-- p_options: [{"place_id": uuid, "score": number|null}, ...] in display order (2 to 8).
create or replace function public.create_plan(
  p_title text,
  p_starts_at timestamptz,
  p_vote_deadline timestamptz,
  p_budget_max int,
  p_areas text[],
  p_tags text[],
  p_group_id uuid,
  p_invitee_ids uuid[],
  p_options jsonb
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

  n := jsonb_array_length(coalesce(p_options, '[]'::jsonb));
  if n < 2 or n > 8 then
    raise exception 'a plan needs 2 to 8 places' using errcode = '22023';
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
                     tags, share_code)
  values (me, p_group_id, btrim(p_title), p_starts_at, p_vote_deadline, p_budget_max,
          coalesce(p_areas, '{}'), coalesce(p_tags, '{}'), code)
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

create or replace function public.lock_plan(p_plan uuid, p_place uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_plan_creator(p_plan) then
    raise exception 'only the creator can lock this plan' using errcode = '42501';
  end if;
  if not exists (select 1 from plans where id = p_plan and status = 'voting') then
    raise exception 'this plan is not open for voting' using errcode = '22023';
  end if;
  if not exists (select 1 from plan_options where plan_id = p_plan and place_id = p_place) then
    raise exception 'that place is not an option in this plan' using errcode = '22023';
  end if;
  if not exists (select 1 from votes where plan_id = p_plan) then
    raise exception 'wait for at least one vote' using errcode = '22023';
  end if;
  update plans set status = 'locked', locked_place_id = p_place, locked_at = now()
    where id = p_plan;
end;
$$;

create or replace function public.cancel_plan(p_plan uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_plan_creator(p_plan) then
    raise exception 'only the creator can cancel this plan' using errcode = '42501';
  end if;
  update plans set status = 'cancelled' where id = p_plan and status = 'voting';
end;
$$;

-- Voting ----------------------------------------------------------------------------------------

-- Shared by both entry points. p_votes: [{"place_id": uuid, "value": -1|0|1}, ...]
create or replace function public._cast_vote(
  p_share_code text, p_user uuid, p_guest_hash text, p_display_name text, p_votes jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  pl plans;
  voter uuid;
  name text := btrim(coalesce(p_display_name, ''));
begin
  select * into pl from plans where share_code = p_share_code;
  if not found then raise exception 'plan not found' using errcode = 'P0002'; end if;
  if pl.status <> 'voting' then
    raise exception 'voting has closed for this plan' using errcode = '22023';
  end if;
  if pl.vote_deadline is not null and pl.vote_deadline < now() then
    raise exception 'voting has closed for this plan' using errcode = '22023';
  end if;
  if char_length(name) not between 1 and 30 then
    raise exception 'name must be 1 to 30 characters' using errcode = '22023';
  end if;
  if jsonb_typeof(p_votes) <> 'array' or jsonb_array_length(p_votes) not between 1 and 8 then
    raise exception 'send 1 to 8 votes' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_votes) v
    where (v ->> 'value') not in ('-1', '0', '1')
       or not exists (
         select 1 from plan_options o
         where o.plan_id = pl.id and o.place_id = (v ->> 'place_id')::uuid)
  ) then
    raise exception 'votes must be yes, maybe or no on this plan''s places' using errcode = '22023';
  end if;

  if p_user is not null then
    insert into plan_voters (plan_id, user_id, display_name) values (pl.id, p_user, name)
      on conflict (plan_id, user_id) do update set display_name = excluded.display_name
      returning id into voter;
  else
    insert into plan_voters (plan_id, guest_token_hash, display_name)
      values (pl.id, p_guest_hash, name)
      on conflict (plan_id, guest_token_hash) do update set display_name = excluded.display_name
      returning id into voter;
  end if;

  insert into votes (voter_id, plan_id, place_id, value)
  select voter, pl.id, (v ->> 'place_id')::uuid, (v ->> 'value')::smallint
  from jsonb_array_elements(p_votes) v
  on conflict (voter_id, place_id) do update set value = excluded.value;

  return voter;
end;
$$;
revoke execute on function public._cast_vote(text, uuid, text, text, jsonb)
  from public, anon, authenticated;

-- Signed-in app users vote as themselves.
create or replace function public.cast_vote_as_user(
  p_share_code text, p_display_name text, p_votes jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  return public._cast_vote(p_share_code, auth.uid(), null, p_display_name, p_votes);
end;
$$;

-- Guests vote through the cast-vote edge function (rate limited), which hashes the token.
create or replace function public.cast_vote_as_guest(
  p_share_code text, p_guest_hash text, p_display_name text, p_votes jsonb,
  p_hearts uuid[] default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
declare voter uuid;
begin
  if p_guest_hash is null or p_guest_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid guest token' using errcode = '22023';
  end if;
  voter := public._cast_vote(p_share_code, null, p_guest_hash, p_display_name, p_votes);
  insert into guest_hearts (guest_token_hash, place_id)
  select p_guest_hash, h from unnest(coalesce(p_hearts, '{}')) as h
  where exists (
    select 1 from plan_options o join plans p on p.id = o.plan_id
    where p.share_code = p_share_code and o.place_id = h)
  on conflict do nothing;
  return voter;
end;
$$;
revoke execute on function public.cast_vote_as_guest(text, text, text, jsonb, uuid[])
  from public, anon, authenticated;

-- Everything the public vote page needs, and nothing more: no user ids, no emails.
create or replace function public.get_plan_public(p_share_code text, p_guest_hash text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'share_code', p.share_code,
    'title', p.title,
    'starts_at', p.starts_at,
    'vote_deadline', p.vote_deadline,
    'status', p.status,
    'locked_place_id', p.locked_place_id,
    'creator_name', c.display_name,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pl.id, 'name', pl.name, 'category', pl.category, 'area', pl.area,
        'address', pl.address, 'lat', pl.lat, 'lng', pl.lng,
        'nearest_mrt', pl.nearest_mrt, 'mrt_name', m.name, 'walk_minutes', pl.walk_minutes,
        'price_band', pl.price_band, 'tags', pl.tags, 'photo_path', pl.photo_path,
        'photo_credit', pl.photo_credit
      ) order by o.position)
      from plan_options o
      join places pl on pl.id = o.place_id
      left join mrt_stations m on m.code = pl.nearest_mrt
      where o.plan_id = p.id), '[]'::jsonb),
    'tallies', coalesce((
      select jsonb_object_agg(t.place_id, jsonb_build_object('yes', t.yes, 'maybe', t.maybe, 'no', t.no))
      from (
        select o.place_id,
          count(*) filter (where v.value = 1) as yes,
          count(*) filter (where v.value = 0) as maybe,
          count(*) filter (where v.value = -1) as no
        from plan_options o
        left join votes v on v.plan_id = o.plan_id and v.place_id = o.place_id
        where o.plan_id = p.id
        group by o.place_id
      ) t), '{}'::jsonb),
    'voters', coalesce((
      select jsonb_agg(pv.display_name order by pv.created_at)
      from plan_voters pv where pv.plan_id = p.id), '[]'::jsonb),
    'my_votes', case when p_guest_hash is null then null else coalesce((
      select jsonb_object_agg(v.place_id, v.value)
      from plan_voters pv join votes v on v.voter_id = pv.id
      where pv.plan_id = p.id and pv.guest_token_hash = p_guest_hash), '{}'::jsonb) end,
    'my_name', case when p_guest_hash is null then null else (
      select pv.display_name from plan_voters pv
      where pv.plan_id = p.id and pv.guest_token_hash = p_guest_hash) end
  )
  from plans p
  join profiles c on c.id = p.creator_id
  where p.share_code = p_share_code and p.status <> 'cancelled';
$$;
revoke execute on function public.get_plan_public(text, text) from public, anon, authenticated;

-- In-app: open a shared link (/p/CODE) as a signed-in user.
create or replace function public.plan_id_for_code(p_share_code text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from plans where share_code = p_share_code and auth.uid() is not null;
$$;

-- After sign-up: move a guest's votes and hearts onto the new account.
create or replace function public.claim_guest(p_user uuid, p_guest_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r plan_voters;
  existing uuid;
  plans_claimed int := 0;
  hearts_claimed int := 0;
begin
  if not exists (select 1 from profiles where id = p_user) then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;
  for r in select * from plan_voters where guest_token_hash = p_guest_hash loop
    select id into existing from plan_voters where plan_id = r.plan_id and user_id = p_user;
    if existing is null then
      update plan_voters set user_id = p_user, guest_token_hash = null where id = r.id;
    else
      -- They already voted as themselves; keep those votes and fill any gaps.
      insert into votes (voter_id, plan_id, place_id, value)
        select existing, v.plan_id, v.place_id, v.value from votes v where v.voter_id = r.id
        on conflict (voter_id, place_id) do nothing;
      delete from plan_voters where id = r.id;
    end if;
    plans_claimed := plans_claimed + 1;
    perform log_event('guest_claimed', p_user, r.plan_id);
  end loop;

  insert into hearts (user_id, place_id)
    select p_user, gh.place_id from guest_hearts gh where gh.guest_token_hash = p_guest_hash
    on conflict do nothing;
  get diagnostics hearts_claimed = row_count;
  delete from guest_hearts where guest_token_hash = p_guest_hash;

  return jsonb_build_object('plans', plans_claimed, 'hearts', hearts_claimed);
end;
$$;
revoke execute on function public.claim_guest(uuid, text) from public, anon, authenticated;

-- Rate limiting (fixed window). Returns false once p_max hits are used within the window.
create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare hits_now int;
begin
  insert into rate_limits as rl (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    window_start = case when rl.window_start < now() - make_interval(secs => p_window_seconds)
                        then now() else rl.window_start end,
    hits = case when rl.window_start < now() - make_interval(secs => p_window_seconds)
                then 1 else rl.hits + 1 end
  returning hits into hits_now;
  if random() < 0.01 then
    delete from rate_limits where window_start < now() - interval '1 day';
  end if;
  return hits_now <= p_max;
end;
$$;
revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;

-- Default: functions are executable by PUBLIC. Make the signed-in-only ones explicit.
revoke execute on function public.username_available(text) from public, anon;
revoke execute on function public.search_profiles(text) from public, anon;
revoke execute on function public.send_friend_request(uuid) from public, anon;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke execute on function public.remove_friend(uuid) from public, anon;
revoke execute on function public.block_user(uuid) from public, anon;
revoke execute on function public.unblock_user(uuid) from public, anon;
revoke execute on function public.list_blocked() from public, anon;
revoke execute on function public.create_plan(text, timestamptz, timestamptz, int, text[], text[], uuid, uuid[], jsonb) from public, anon;
revoke execute on function public.lock_plan(uuid, uuid) from public, anon;
revoke execute on function public.cancel_plan(uuid) from public, anon;
revoke execute on function public.cast_vote_as_user(text, text, jsonb) from public, anon;
revoke execute on function public.plan_id_for_code(text) from public, anon;
revoke execute on function public.new_share_code() from public, anon, authenticated;
grant execute on function public.username_available(text), public.search_profiles(text),
  public.send_friend_request(uuid), public.respond_friend_request(uuid, boolean),
  public.remove_friend(uuid), public.block_user(uuid), public.unblock_user(uuid),
  public.list_blocked(),
  public.create_plan(text, timestamptz, timestamptz, int, text[], text[], uuid, uuid[], jsonb),
  public.lock_plan(uuid, uuid), public.cancel_plan(uuid),
  public.cast_vote_as_user(text, text, jsonb), public.plan_id_for_code(text)
  to authenticated;
grant execute on function public._cast_vote(text, uuid, text, text, jsonb),
  public.cast_vote_as_guest(text, text, text, jsonb, uuid[]),
  public.get_plan_public(text, text), public.claim_guest(uuid, text),
  public.hit_rate_limit(text, int, int), public.new_share_code()
  to service_role;

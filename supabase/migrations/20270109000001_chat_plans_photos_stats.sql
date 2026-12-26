-- Whole plans in chats, plans as stories, photos of places from anyone, drawn profile pictures,
-- a statistics page on its own link, and a daily plan limit nobody meets by testing (ADR-077).
--
--   send_plan_message()    a plan for picked friends now also lands in each one's chat, as a plan
--   send_plan_to_chat()    puts a plan you are in into one of your chats
--   chat_plans()           every plan in a chat, whole: stops, times, places, cost, who is in (a count)
--   plan_stories()         plans from friends for the row of rings; `is_close` is the VIEWER'S own list
--                          (or their own message), so nobody learns they are on someone else's
--   answer_chat_plan()     "I'm in" from the card in a chat
--   add_place_photo(), report_place_photo(), remove_place_photo(), my_place_photos()
--   admin_photo_reports(), admin_photo_decide()
--   app_stats(key)         totals only, for whoever holds the private link

-- 1. The daily limit: 10 stopped the founder testing his own app. Searches cost nothing until the
-- free Google allowance runs out, and that has its own stop (api_usage_hit), for everyone together.
create or replace function public.record_ai_plan_run(
  p_kind text, p_hash text, p_provider text, p_plan uuid default null, p_model text default null,
  p_tokens_in int default null, p_tokens_out int default null, p_google_calls int default null,
  p_cost numeric default null, p_verdict text default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_kind not in ('full', 'partial') then
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  if p_kind = 'full' and (select count(*) from plan_generations
      where user_id = v_me and kind = 'full' and created_at > now() - interval '24 hours') >= 200 then
    raise exception 'That is 200 plans in a day. Take a break and try again tomorrow.'
      using errcode = 'P0001', hint = 'daily_limit';
  end if;
  if p_kind = 'partial' then
    if p_plan is not null and not public.is_plan_participant(p_plan) then
      raise exception 'not your plan' using errcode = '42501';
    end if;
    if (select count(*) from plan_generations
         where user_id = v_me and kind = 'partial' and planner = 'ai_v1' and provider = 'ai'
           and coalesce(plan_id::text, request_hash) = coalesce(p_plan::text, p_hash)
           and created_at > now() - interval '24 hours') >= 3 and p_provider = 'ai' then
      raise exception 'This plan has used its 3 smart edits today. Swaps and moves still work.'
        using errcode = 'P0001', hint = 'plan_limit';
    end if;
  end if;
  insert into plan_generations (user_id, plan_id, kind, request_hash, provider, model, tokens_in,
                                tokens_out, planner, google_calls, estimated_cost_usd, verdict)
  values (v_me, p_plan, p_kind, p_hash, p_provider, left(p_model, 80), p_tokens_in, p_tokens_out,
          'ai_v1', p_google_calls, p_cost, p_verdict)
  returning id into v_id;
  return v_id;
end $$;
create or replace function public.record_plan_generation(
  p_kind text, p_hash text, p_provider text, p_plan uuid default null, p_model text default null,
  p_tokens_in int default null, p_tokens_out int default null, p_result jsonb default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_kind = 'full' and (select count(*) from plan_generations
      where user_id = v_me and kind = 'full' and created_at > now() - interval '24 hours') >= 200 then
    raise exception 'That is 200 plans in a day. Take a break and try again tomorrow.'
      using errcode = 'P0001', hint = 'daily_limit';
  end if;
  if p_kind = 'partial' then
    if p_plan is null or not public.is_plan_participant(p_plan) then
      raise exception 'not your plan' using errcode = '42501';
    end if;
    if (select count(*) from plan_generations where plan_id = p_plan and kind = 'partial') >= 3 then
      raise exception 'This plan has used its 3 swaps. Edit the stop by hand instead.'
        using errcode = 'P0001', hint = 'plan_limit';
    end if;
  end if;
  if p_plan is not null and p_kind = 'full' and not public.is_plan_creator(p_plan) then
    raise exception 'not your plan' using errcode = '42501';
  end if;
  insert into plan_generations (user_id, plan_id, kind, request_hash, provider, model, tokens_in,
                                tokens_out, result)
  values (v_me, p_plan, p_kind, p_hash, p_provider, p_model, p_tokens_in, p_tokens_out, p_result)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.plan_generation_allowance(p_plan uuid default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'today_used', (select count(*) from plan_generations
                    where user_id = auth.uid() and kind = 'full'
                      and created_at > now() - interval '24 hours'),
    'today_limit', 200,
    'plan_used', case when p_plan is null then 0 else (
                    select count(*) from plan_generations
                    where user_id = auth.uid() and plan_id = p_plan and kind = 'partial') end,
    'plan_limit', 3)
  where auth.uid() is not null;
$$;

-- 2. Plans in chats --------------------------------------------------------------------------------------
-- One shape for a plan wherever it is a card. Callers decide who may see it first.
create or replace function public._plan_cards(p_plans uuid[], p_user uuid)
returns table (
  plan_id uuid, share_code text, sender_id uuid, sender_name text, sender_avatar text, title text, body text,
  sent_at timestamptz, starts_at timestamptz, budget_max int, status text, my_answer text, in_count int,
  open boolean, is_message boolean, is_close boolean, audience text, can_open boolean, stops jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.share_code, p.creator_id, pr.display_name, pr.avatar_url, p.title, m.body,
         coalesce(m.created_at, p.created_at), p.starts_at, p.budget_max, p.status,
         (select r.value from plan_voters v join plan_responses r on r.voter_id = v.id
           where v.plan_id = p.id and v.user_id = p_user),
         (select count(*)::int from plan_responses r where r.plan_id = p.id and r.value = 'yes'),
         case when m.plan_id is not null then public._message_open(p.status, p.starts_at, m.created_at)
              else p.status = 'voting' and coalesce(p.starts_at > now(), true) end,
         m.plan_id is not null,
         case when p.creator_id = p_user then coalesce(m.audience = 'close', false)
              else exists (select 1 from close_friends c where c.owner_id = p_user and c.friend_id = p.creator_id) end,
         case when p.creator_id = p_user then m.audience end,
         p.creator_id = p_user
           or exists (select 1 from plan_voters v where v.plan_id = p.id and v.user_id = p_user)
           or exists (select 1 from plan_invitees i where i.plan_id = p.id and i.user_id = p_user)
           or exists (select 1 from groups g where g.id = p.group_id and g.owner_id = p_user)
           or exists (select 1 from group_members gm where gm.group_id = p.group_id and gm.user_id = p_user),
         coalesce((select jsonb_agg(jsonb_build_object(
             'id', s.id, 'name', s.name, 'address', s.address, 'place_id', s.place_id, 'lat', s.lat, 'lng', s.lng,
             'starts_at', s.starts_at, 'minutes', s.duration_minutes, 'travel', s.travel_minutes,
             'cost', s.cost_per_person, 'kind', s.stop_kind) order by s.position)
           from plan_stops s where s.plan_id = p.id), '[]'::jsonb)
  from plans p join profiles pr on pr.id = p.creator_id left join plan_messages m on m.plan_id = p.id
  where p.id = any (p_plans);
$$;
revoke execute on function public._plan_cards(uuid[], uuid) from public, anon, authenticated;
grant execute on function public._plan_cards(uuid[], uuid) to service_role;

create or replace function public.chat_plans(p_conversation uuid)
returns table (
  plan_id uuid, share_code text, sender_id uuid, sender_name text, sender_avatar text, title text, body text,
  sent_at timestamptz, starts_at timestamptz, budget_max int, status text, my_answer text, in_count int,
  open boolean, is_message boolean, is_close boolean, audience text, can_open boolean, stops jsonb)
language sql stable security definer set search_path = public as $$
  select c.* from public._plan_cards(array(
      select x.plan_id from (
        select m.plan_id, max(m.created_at) as at from messages m
        where m.conversation_id = p_conversation and m.plan_id is not null
        group by m.plan_id order by 2 desc limit 100) x), auth.uid()) c
  where auth.uid() is not null and public.can_access_conversation(p_conversation)
    and not public.blocked_pair(c.sender_id, auth.uid());
$$;
revoke execute on function public.chat_plans(uuid) from public, anon;
grant execute on function public.chat_plans(uuid) to authenticated, service_role;

-- The row of rings: open plans sent to all friends or to close friends, and your own. Plans for one
-- friend or a group live in that chat.
create or replace function public.plan_stories()
returns table (
  plan_id uuid, share_code text, sender_id uuid, sender_name text, sender_avatar text, title text, body text,
  sent_at timestamptz, starts_at timestamptz, budget_max int, status text, my_answer text, in_count int,
  open boolean, is_message boolean, is_close boolean, audience text, can_open boolean, stops jsonb)
language sql stable security definer set search_path = public as $$
  select c.* from public._plan_cards(array(
      select m.plan_id from plan_messages m join plans p on p.id = m.plan_id
      where auth.uid() is not null and m.audience in ('friends', 'close')
        and public._message_open(p.status, p.starts_at, m.created_at)
        and public._message_is_for(p.id, auth.uid())
      order by m.created_at desc limit 60), auth.uid()) c
  order by (c.sender_id = auth.uid()) desc, c.sent_at desc;
$$;
revoke execute on function public.plan_stories() from public, anon;
grant execute on function public.plan_stories() to authenticated, service_role;

create or replace function public.send_plan_to_chat(p_conversation uuid, p_plan uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); p plans;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not public.can_access_conversation(p_conversation) then
    raise exception 'you can no longer message here' using errcode = '42501';
  end if;
  if not public.hit_rate_limit('plan-chat:' || me::text, 20, 60) then
    raise exception 'slow down: too many messages' using errcode = '54000';
  end if;
  select * into p from plans where id = p_plan;
  if p.id is null or not public.is_plan_participant(p_plan) or p.status = 'cancelled' then
    raise exception 'plan not found' using errcode = 'P0002';
  end if;
  insert into messages (conversation_id, sender_id, body, plan_id) values (p_conversation, me, p.title, p_plan);
end $$;
revoke execute on function public.send_plan_to_chat(uuid, uuid) from public, anon;
grant execute on function public.send_plan_to_chat(uuid, uuid) to authenticated, service_role;

-- 'yes', 'maybe', or null to take it back. Being in the chat is what lets you answer.
create or replace function public.answer_chat_plan(p_conversation uuid, p_plan uuid, p_value text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); p plans;
begin
  if me is null or not public.can_access_conversation(p_conversation)
     or not exists (select 1 from messages where conversation_id = p_conversation and plan_id = p_plan) then
    raise exception 'plan not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from plan_messages where plan_id = p_plan) and public._message_is_for(p_plan, me) then
    perform public.answer_plan_message(p_plan, p_value);
    return;
  end if;
  select * into p from plans where id = p_plan;
  if p.creator_id = me then raise exception 'it is your plan' using errcode = '22023'; end if;
  if public.blocked_pair(p.creator_id, me) then raise exception 'plan not found' using errcode = 'P0002'; end if;
  if p.status <> 'voting' or p.starts_at < now() then
    raise exception 'this one is over' using errcode = '22023';
  end if;
  if p_value is null then
    delete from plan_voters where plan_id = p_plan and user_id = me;
    if p.group_id is null then delete from plan_invitees where plan_id = p_plan and user_id = me; end if;
    return;
  end if;
  if p_value not in ('yes', 'maybe') then
    raise exception 'say you are in, or suggest a change' using errcode = '22023';
  end if;
  perform public._respond(p.share_code, me, null, null, p_value);
  if p.group_id is null then
    insert into plan_invitees (plan_id, user_id) values (p_plan, me) on conflict do nothing;
  end if;
end $$;
revoke execute on function public.answer_chat_plan(uuid, uuid, text) from public, anon;
grant execute on function public.answer_chat_plan(uuid, uuid, text) to authenticated, service_role;

-- The per-minute stop is for typed messages. Only functions can set plan_id, and they have their own.
create or replace function public.on_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.plan_id is null and not public.hit_rate_limit('msg:' || new.sender_id::text, 30, 60) then
    raise exception 'slow down: too many messages' using errcode = '54000';
  end if;
  new.body := btrim(new.body);
  new.created_at := now();
  return new;
end $$;

-- A plan for picked friends goes into each one's chat. They still do not see who else got it.
create or replace function public.plan_message_to_chats()
returns trigger language plpgsql security definer set search_path = public as $$
declare me uuid; msg text;
begin
  select p.creator_id, m.body into me, msg from plans p join plan_messages m on m.plan_id = p.id where p.id = new.plan_id;
  insert into messages (conversation_id, sender_id, body, plan_id) values (public.open_dm(new.user_id), me, msg, new.plan_id);
  return new;
end $$;
revoke execute on function public.plan_message_to_chats() from public, anon, authenticated;
grant execute on function public.plan_message_to_chats() to service_role;
drop trigger if exists plan_message_to_chats on public.plan_message_people;
create trigger plan_message_to_chats after insert on public.plan_message_people
  for each row execute function public.plan_message_to_chats();

-- 3. A drawn profile picture: 'face:' and which part of each kind, for example face:2-5-1-0-3-2-4-7 ----------
alter table public.profiles drop constraint if exists profiles_avatar_path_check;
alter table public.profiles add constraint profiles_avatar_path_check check (
  avatar_url is null
  or avatar_url ~ '^face:[0-9]{1,2}(-[0-9]{1,2}){7}$'
  or avatar_url ~ ('^avatars/' || id::text || '/[A-Za-z0-9._-]+$')
);

-- 4. Photos of places from anyone ---------------------------------------------------------------------------
alter table public.place_images drop constraint if exists place_images_source_check;
alter table public.place_images add constraint place_images_source_check
  check (source in ('commons', 'upload', 'other', 'community'));
-- Who added it is for moderation only: the API can never read it.
alter table public.place_images add column if not exists uploaded_by uuid references public.profiles on delete cascade;
alter table public.place_images add column if not exists hidden_at timestamptz;
alter table public.place_images add column if not exists checked_at timestamptz;
create index if not exists place_images_uploader_idx on public.place_images (uploaded_by) where uploaded_by is not null;
create index if not exists place_images_hidden_idx on public.place_images (hidden_at) where hidden_at is not null;
revoke select on public.place_images from anon, authenticated;
grant select (id, place_id, storage_path, is_primary, display_order, credit, source_url, representative, source,
              created_at, licence, hidden_at) on public.place_images to anon, authenticated;
alter policy place_images_select on public.place_images
  using ((hidden_at is null or public.is_admin()) and exists (select 1 from public.places p where p.id = place_id));

create or replace function public.place_images_sync()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pid uuid := case when tg_op = 'DELETE' then old.place_id else new.place_id end;
  img public.place_images;
begin
  select * into img from public.place_images
    where place_id = pid and hidden_at is null order by is_primary desc, display_order, created_at limit 1;
  update public.places set
    photo_path = img.storage_path,
    photo_credit = img.credit,
    photo_source_url = img.source_url,
    photo_representative = coalesce(img.representative, false)
  where id = pid
    and (photo_path is distinct from img.storage_path
      or photo_credit is distinct from img.credit
      or photo_source_url is distinct from img.source_url
      or photo_representative is distinct from coalesce(img.representative, false));
  return null;
end $$;

create table if not exists public.place_image_reports (
  image_id uuid not null references public.place_images on delete cascade,
  reporter_id uuid not null references public.profiles on delete cascade,
  reason text not null check (reason in ('sexual', 'violent', 'person', 'wrong', 'other')),
  created_at timestamptz not null default now(),
  primary key (image_id, reporter_id)
);
alter table public.place_image_reports enable row level security;
revoke all on public.place_image_reports from public, anon, authenticated;
grant all on public.place_image_reports to service_role;

-- 40 files a day each (a photo is two: the picture and its small copy).
create or replace function public.may_upload_place_photo()
returns boolean language sql volatile security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from profiles where id = auth.uid())
    and public.hit_rate_limit('photo-file:' || auth.uid()::text, 40, 86400);
$$;
revoke execute on function public.may_upload_place_photo() from public, anon;
grant execute on function public.may_upload_place_photo() to authenticated, service_role;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists place_photos_community_insert on storage.objects';
    execute 'drop policy if exists place_photos_community_select_own on storage.objects';
    execute 'drop policy if exists place_photos_community_delete_own on storage.objects';
    execute 'drop policy if exists place_photos_admin_select on storage.objects';
    -- Deleting a file needs to see it first: a photo an admin takes down must be gone, not hidden.
    execute $p$create policy place_photos_admin_select on storage.objects for select to authenticated
      using (bucket_id = 'place-photos' and public.is_admin())$p$;
    -- The name is random, so the public address never says who added it.
    execute $p$create policy place_photos_community_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'place-photos' and name ~ '^(thumbs/)?community/[0-9a-f-]{36}\.jpg$'
                  and public.may_upload_place_photo())$p$;
    execute $p$create policy place_photos_community_select_own on storage.objects for select to authenticated
      using (bucket_id = 'place-photos' and name ~ '^(thumbs/)?community/' and owner_id = auth.uid()::text)$p$;
    execute $p$create policy place_photos_community_delete_own on storage.objects for delete to authenticated
      using (bucket_id = 'place-photos' and name ~ '^(thumbs/)?community/' and owner_id = auth.uid()::text)$p$;
  end if;
end $$;

-- p_doubt: the check on the person's own device was not sure, so an admin looks before anyone sees it.
create or replace function public.add_place_photo(p_place uuid, p_path text, p_doubt boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); new_id uuid; mine boolean := true;
begin
  if me is null or not exists (select 1 from profiles where id = me) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_path is null or p_path !~ '^community/[0-9a-f-]{36}\.jpg$' then
    raise exception 'unknown photo' using errcode = '22023';
  end if;
  if not exists (select 1 from places where id = p_place and status = 'active') then
    raise exception 'place not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'select exists (select 1 from storage.objects where bucket_id = ''place-photos'' and name = $1 and owner_id = $2)'
      into mine using p_path, me::text;
  end if;
  if not mine then raise exception 'unknown photo' using errcode = '22023'; end if;
  if (select count(*) from place_images where uploaded_by = me and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'That is 20 photos today. Thank you! More tomorrow.' using errcode = 'P0001';
  end if;
  if (select count(*) from place_images where place_id = p_place and hidden_at is null) >= 30 then
    raise exception 'This place has plenty of photos already' using errcode = 'P0001';
  end if;
  insert into place_images (place_id, storage_path, is_primary, display_order, credit, source, uploaded_by, hidden_at)
  values (p_place, p_path, false,
          least(99, 1 + coalesce((select max(display_order) from place_images where place_id = p_place), 0)),
          'Added by someone on Hangoutz', 'community', me, case when p_doubt then now() end)
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.add_place_photo(uuid, text, boolean) from public, anon;
grant execute on function public.add_place_photo(uuid, text, boolean) to authenticated, service_role;

create or replace function public.my_place_photos(p_place uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from place_images where place_id = p_place and uploaded_by = auth.uid();
$$;
revoke execute on function public.my_place_photos(uuid) from public, anon;
grant execute on function public.my_place_photos(uuid) to authenticated, service_role;

create or replace function public.remove_place_photo(p_image uuid)
returns text language plpgsql security definer set search_path = public as $$
declare path text;
begin
  delete from place_images where id = p_image and uploaded_by = auth.uid() returning storage_path into path;
  if path is null then raise exception 'photo not found' using errcode = 'P0002'; end if;
  return path;
end $$;
revoke execute on function public.remove_place_photo(uuid) from public, anon;
grant execute on function public.remove_place_photo(uuid) to authenticated, service_role;

-- Sexual or violent: hidden at the first report. Anything else: at the second. An admin's yes stands.
create or replace function public.report_place_photo(p_image uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); img place_images;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_reason is null or p_reason not in ('sexual', 'violent', 'person', 'wrong', 'other') then
    raise exception 'say what is wrong with it' using errcode = '22023';
  end if;
  if not public.hit_rate_limit('photo-report:' || me::text, 20, 86400) then
    raise exception 'That is a lot of reports today. Try again tomorrow.' using errcode = 'P0001';
  end if;
  select * into img from place_images where id = p_image and hidden_at is null;
  if img.id is null then return; end if;
  insert into place_image_reports (image_id, reporter_id, reason) values (p_image, me, p_reason)
    on conflict (image_id, reporter_id) do update set reason = excluded.reason;
  if img.source = 'community' and img.checked_at is null
     and (p_reason in ('sexual', 'violent')
          or (select count(*) from place_image_reports where image_id = p_image) >= 2) then
    update place_images set hidden_at = now(), is_primary = false where id = p_image;
  end if;
end $$;
revoke execute on function public.report_place_photo(uuid, text) from public, anon;
grant execute on function public.report_place_photo(uuid, text) to authenticated, service_role;

create or replace function public.admin_photo_reports()
returns table (id uuid, place_id uuid, place_name text, storage_path text, hidden boolean, reasons text[], created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.id, i.place_id, p.name, i.storage_path, i.hidden_at is not null,
         array(select distinct r.reason from place_image_reports r where r.image_id = i.id), i.created_at
  from place_images i join places p on p.id = i.place_id
  where public.is_admin() and i.checked_at is null
    and (i.hidden_at is not null or exists (select 1 from place_image_reports r where r.image_id = i.id))
  order by i.created_at limit 100;
$$;
revoke execute on function public.admin_photo_reports() from public, anon;
grant execute on function public.admin_photo_reports() to authenticated, service_role;

create or replace function public.admin_photo_decide(p_image uuid, p_keep boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if p_keep then update place_images set hidden_at = null, checked_at = now() where id = p_image;
  else delete from place_images where id = p_image; end if;
end $$;
revoke execute on function public.admin_photo_decide(uuid, boolean) from public, anon;
grant execute on function public.admin_photo_decide(uuid, boolean) to authenticated, service_role;

alter function public.export_my_data() rename to export_my_data_v16;
revoke execute on function public.export_my_data_v16() from public, anon, authenticated;
grant execute on function public.export_my_data_v16() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v16() || jsonb_build_object(
    'place_photos', (select coalesce(jsonb_agg(jsonb_build_object('place', p.name, 'file', i.storage_path,
         'on', i.created_at::date) order by i.created_at), '[]')
       from place_images i join places p on p.id = i.place_id where i.uploaded_by = auth.uid()),
    'place_photo_reports', (select coalesce(jsonb_agg(jsonb_build_object('reason', r.reason,
         'on', r.created_at::date) order by r.created_at), '[]')
       from place_image_reports r where r.reporter_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

-- 5. Statistics on a private link: totals only, never a person ----------------------------------------------
create table if not exists public.stats_links (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.stats_links enable row level security;
revoke all on public.stats_links from public, anon, authenticated;
grant all on public.stats_links to service_role;
insert into public.stats_links (key_hash) values ('ebe23d692e5058bac304f40c2415f101d9ae934b4ef989368d2279461a4f14a1') on conflict do nothing;

create or replace function public.app_stats(p_key text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Singapore')::date;
begin
  if not public.is_admin() and not exists (
       select 1 from stats_links where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')) then
    raise exception 'this link does not open the statistics' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'at', now(),
    'accounts', (select count(*) from profiles),
    'signed_in_ever', (select count(distinct user_id) from activity_days),
    'active_today', (select count(*) from activity_days where day = today),
    'active_7', (select count(distinct user_id) from activity_days where day > today - 7),
    'active_30', (select count(distinct user_id) from activity_days where day > today - 30),
    'returning_7', (select count(distinct a.user_id) from activity_days a where a.day > today - 7
                     and exists (select 1 from activity_days b where b.user_id = a.user_id and b.day <= today - 7)),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date,
        'signups', (select count(*) from profiles p where (p.created_at at time zone 'Asia/Singapore')::date = d::date),
        'active', (select count(*) from activity_days a where a.day = d::date),
        'plans', (select count(*) from plans p where (p.created_at at time zone 'Asia/Singapore')::date = d::date))
        order by d) from generate_series(today - 29, today, interval '1 day') d),
    'friendships', (select count(*) from friendships where status = 'accepted'),
    'people_with_a_friend', (select count(*) from profiles p where exists (select 1 from friendships f
        where f.status = 'accepted' and p.id in (f.requester_id, f.addressee_id))),
    'groups', (select count(*) from groups),
    'plans', (select count(*) from plans),
    'plans_7', (select count(*) from plans where created_at > now() - interval '7 days'),
    'ai_plans', (select count(*) from plan_generations where kind = 'full'),
    'ai_plans_7', (select count(*) from plan_generations where kind = 'full' and created_at > now() - interval '7 days'),
    'people_who_planned', (select count(distinct creator_id) from plans),
    'yes_answers', (select count(*) from plan_responses where value = 'yes'),
    'messages_7', (select count(*) from messages where created_at > now() - interval '7 days'),
    'hearts', (select count(*) from hearts),
    'places', (select count(*) from places where status = 'active'),
    'places_with_photo', (select count(*) from places where status = 'active' and photo_path is not null),
    'open_places', (select count(*) from open_places),
    'events', (select count(*) from opportunities where status = 'published' and audience = 'public'),
    'community_photos', (select count(*) from place_images where source = 'community'),
    'waiting', jsonb_build_object(
      'photos', (select count(*) from place_images i where i.checked_at is null and (i.hidden_at is not null
                  or exists (select 1 from place_image_reports r where r.image_id = i.id))),
      'listings', (select count(*) from opportunities where status = 'pending')),
    'google', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'what', sku, 'used', count) order by month desc, sku), '[]')
                from (select * from api_usage order by month desc, sku limit 12) u));
end $$;
revoke execute on function public.app_stats(text) from public;
grant execute on function public.app_stats(text) to anon, authenticated, service_role;

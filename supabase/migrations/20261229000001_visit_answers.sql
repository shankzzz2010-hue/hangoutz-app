-- v4 release 2 (ADR-064): one quick tap after a visit ("Was it crowded?").
-- The rows are private to the person. Everyone else only ever gets counts, and only once at least
-- three people say the same thing, so no count can be traced to one of them.
create table if not exists public.visit_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  place_id uuid references public.places on delete cascade,
  -- A place only Google lists: its id and our own people's answer, nothing else of Google's.
  google_place_id text check (google_place_id ~ '^[A-Za-z0-9_-]{10,}$' and char_length(google_place_id) <= 300),
  question text not null check (question in ('crowded', 'queue', 'booked')),
  answer boolean not null,
  weekend boolean not null,
  answered_on date not null default ((now() at time zone 'Asia/Singapore')::date),
  check (num_nonnulls(place_id, google_place_id) = 1)
);
create unique index if not exists visit_answers_place_key
  on public.visit_answers (user_id, place_id, question, weekend) where place_id is not null;
create unique index if not exists visit_answers_google_key
  on public.visit_answers (user_id, google_place_id, question, weekend) where google_place_id is not null;
create index if not exists visit_answers_place_idx on public.visit_answers (place_id);
create index if not exists visit_answers_google_idx on public.visit_answers (google_place_id);

alter table public.visit_answers enable row level security;
revoke all on public.visit_answers from public, anon, authenticated;
grant select, delete on public.visit_answers to authenticated;
grant all on public.visit_answers to service_role;
drop policy if exists visit_answers_own_read on public.visit_answers;
create policy visit_answers_own_read on public.visit_answers for select to authenticated
  using (user_id = auth.uid());
drop policy if exists visit_answers_own_delete on public.visit_answers;
create policy visit_answers_own_delete on public.visit_answers for delete to authenticated
  using (user_id = auth.uid());

-- The daily counter takes any named action from now on; it is written only by our own functions.
alter table public.action_log drop constraint if exists action_log_action_check;
alter table public.action_log add constraint action_log_action_check check (action ~ '^[a-z_]{3,30}$');

-- Only someone who has been may answer: they marked the place as visited, or a plan they were
-- going to has a stop there that has started.
create or replace function public.answer_visit(
  p_question text, p_answer boolean, p_weekend boolean,
  p_place uuid default null, p_google text default null)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if num_nonnulls(p_place, p_google) <> 1 or p_answer is null or p_weekend is null then
    raise exception 'one place, one answer' using errcode = '22023';
  end if;
  if not (
    exists (select 1 from visits v where v.user_id = v_me and v.place_id = p_place)
    or exists (
      select 1 from plan_stops s join plans p on p.id = s.plan_id
      where s.starts_at < now() and p.status <> 'cancelled'
        and is_plan_participant(p.id, v_me)
        and (s.place_id = p_place or (s.provider = 'google_places' and s.provider_place_id = p_google)))
  ) then
    raise exception 'only people who have been can answer' using errcode = '42501';
  end if;
  perform count_action(v_me, 'visit_answer', 60, 'that is a lot of answers for one day; try again tomorrow');
  if p_place is not null then
    insert into visit_answers (user_id, place_id, question, answer, weekend)
      values (v_me, p_place, p_question, p_answer, p_weekend)
      on conflict (user_id, place_id, question, weekend) where place_id is not null
      do update set answer = excluded.answer, answered_on = excluded.answered_on;
  else
    insert into visit_answers (user_id, google_place_id, question, answer, weekend)
      values (v_me, p_google, p_question, p_answer, p_weekend)
      on conflict (user_id, google_place_id, question, weekend) where google_place_id is not null
      do update set answer = excluded.answer, answered_on = excluded.answered_on;
  end if;
end;
$$;
revoke execute on function public.answer_visit(text, boolean, boolean, uuid, text) from public, anon;
grant execute on function public.answer_visit(text, boolean, boolean, uuid, text) to authenticated;

-- Counts only, from the last year, and only where three or more people agree.
create or replace function public.people_say(p_places uuid[] default '{}', p_google text[] default '{}')
returns table (place_key text, question text, weekend boolean, yes int, people int, as_of date)
language sql stable security definer set search_path = public as $$
  select case when a.place_id is not null then 'catalogue:' || a.place_id
              else 'google_places:' || a.google_place_id end,
         a.question, a.weekend,
         (count(*) filter (where a.answer))::int, count(*)::int, max(a.answered_on)
  from visit_answers a
  where (a.place_id = any (coalesce(p_places, '{}')) or a.google_place_id = any (coalesce(p_google, '{}')))
    and a.answered_on > current_date - 365
  group by a.place_id, a.google_place_id, a.question, a.weekend
  having greatest(count(*) filter (where a.answer), count(*) filter (where not a.answer)) >= 3
$$;
revoke execute on function public.people_say(uuid[], text[]) from public, anon;
grant execute on function public.people_say(uuid[], text[]) to authenticated, service_role;

alter function public.export_my_data() rename to export_my_data_v10;
revoke execute on function public.export_my_data_v10() from public, anon, authenticated;
grant execute on function public.export_my_data_v10() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v10()
    || jsonb_build_object('after_visit_answers',
      (select coalesce(jsonb_agg(jsonb_build_object('place', p.name, 'google_place_id', a.google_place_id,
         'question', a.question, 'answer', a.answer, 'weekend', a.weekend, 'on', a.answered_on)
         order by a.answered_on), '[]')
       from visit_answers a left join places p on p.id = a.place_id where a.user_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

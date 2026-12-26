-- v4 release 4 (ADR-066): Explore's checked facts, ratings and comments, and private plan drafts.
-- Additive. Apply after 20261230000001_welcome.sql and before the website that uses it.

-- Checked facts --------------------------------------------------------------------------------------
-- What an admin checked about a place or event, with where they read it. Explore's labels ("New",
-- "Hidden gem") and its "why it's worth going" line come from here and from nowhere else.
create table if not exists public.discovery_facts (
  id uuid primary key default gen_random_uuid(),
  place_id uuid unique references public.places on delete cascade,
  opportunity_id uuid unique references public.opportunities on delete cascade,
  -- Overrides what the kind says (a famous park is still a park; an odd one may not be).
  common boolean,
  opened_on date,
  why text check (char_length(btrim(why)) between 10 and 160),
  source_url text check (source_url ~ '^https://[^\s<>"]{4,}$' and char_length(source_url) <= 508),
  hidden_gem boolean not null default false,
  checked_on date not null default ((now() at time zone 'Asia/Singapore')::date),
  check (num_nonnulls(place_id, opportunity_id) = 1),
  -- No claim without its source.
  check (source_url is not null or (why is null and opened_on is null and not hidden_gem)),
  check (not hidden_gem or why is not null)
);
alter table public.discovery_facts enable row level security;
revoke all on public.discovery_facts from public, anon, authenticated;
grant select on public.discovery_facts to anon, authenticated;
grant insert, update, delete on public.discovery_facts to authenticated;
grant all on public.discovery_facts to service_role;
-- As visible as the place or event itself: these subqueries run under the reader's own policies.
drop policy if exists discovery_facts_read on public.discovery_facts;
create policy discovery_facts_read on public.discovery_facts for select to anon, authenticated
  using (exists (select 1 from public.places p where p.id = place_id)
      or exists (select 1 from public.opportunities o where o.id = opportunity_id));
drop policy if exists discovery_facts_admin on public.discovery_facts;
create policy discovery_facts_admin on public.discovery_facts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Been there: one rating and one comment -------------------------------------------------------------
create table if not exists public.place_ratings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  place_id uuid references public.places on delete cascade,
  -- A place only Google lists: its id and our own rating, nothing else of Google's.
  google_place_id text check (google_place_id ~ '^[A-Za-z0-9_-]{10,}$' and char_length(google_place_id) <= 300),
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(btrim(comment)) between 1 and 300),
  audience text not null default 'friends' check (audience in ('friends', 'everyone')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Hidden after three reports, until an admin has looked.
  hidden_at timestamptz,
  reviewed_at timestamptz,
  check (num_nonnulls(place_id, google_place_id) = 1)
);
create unique index if not exists place_ratings_place_key on public.place_ratings (user_id, place_id) where place_id is not null;
create unique index if not exists place_ratings_google_key on public.place_ratings (user_id, google_place_id) where google_place_id is not null;
create index if not exists place_ratings_place_idx on public.place_ratings (place_id);
create index if not exists place_ratings_google_idx on public.place_ratings (google_place_id);
alter table public.place_ratings enable row level security;
revoke all on public.place_ratings from public, anon, authenticated;
grant select, delete on public.place_ratings to authenticated;
grant all on public.place_ratings to service_role;
-- The rows are the author's alone. Everyone else goes through place_reviews(), which leaves out who.
drop policy if exists place_ratings_own_read on public.place_ratings;
create policy place_ratings_own_read on public.place_ratings for select to authenticated using (user_id = auth.uid());
drop policy if exists place_ratings_own_delete on public.place_ratings;
create policy place_ratings_own_delete on public.place_ratings for delete to authenticated using (user_id = auth.uid());
drop trigger if exists place_ratings_profanity on public.place_ratings;
create trigger place_ratings_profanity before insert or update on public.place_ratings
  for each row execute function public.reject_profanity('comment');

-- Hiding everything from an author you cannot name. Nobody reads this table, not even its owner:
-- a list of names here would say who wrote an anonymous comment.
create table if not exists public.rating_mutes (
  user_id uuid not null references public.profiles on delete cascade,
  author_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, author_id)
);
create index if not exists rating_mutes_author_idx on public.rating_mutes (author_id);
alter table public.rating_mutes enable row level security;
revoke all on public.rating_mutes from public, anon, authenticated;
grant all on public.rating_mutes to service_role;

create table if not exists public.rating_reports (
  rating_id uuid not null references public.place_ratings on delete cascade,
  reporter_id uuid not null references public.profiles on delete cascade,
  reason text not null check (reason in ('harassment', 'personal_info', 'spam', 'untrue', 'other')),
  created_at timestamptz not null default now(),
  primary key (rating_id, reporter_id)
);
create index if not exists rating_reports_reporter_idx on public.rating_reports (reporter_id);
alter table public.rating_reports enable row level security;
revoke all on public.rating_reports from public, anon, authenticated;
grant all on public.rating_reports to service_role;

-- Whether someone may read one rating. Internal: it answers about two people.
create or replace function public.rating_shown(r public.place_ratings, p_me uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select r.user_id = p_me or (
    p_me is not null and r.hidden_at is null
    and not blocked_pair(r.user_id, p_me)
    and not exists (select 1 from rating_mutes m
                    where (m.user_id = p_me and m.author_id = r.user_id) or (m.user_id = r.user_id and m.author_id = p_me))
    and (r.audience = 'everyone' and r.comment is not null
         or exists (select 1 from friendships f where f.status = 'accepted'
                    and ((f.requester_id = p_me and f.addressee_id = r.user_id)
                      or (f.requester_id = r.user_id and f.addressee_id = p_me)))))
$$;
revoke execute on function public.rating_shown(public.place_ratings, uuid) from public, anon, authenticated;
grant execute on function public.rating_shown(public.place_ratings, uuid) to service_role;

-- Only someone who has been: they marked it, or a plan they were going to had a stop there.
create or replace function public.rate_place(
  p_rating int, p_comment text default null, p_audience text default 'friends',
  p_place uuid default null, p_google text default null)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_comment text := nullif(btrim(regexp_replace(coalesce(p_comment, ''), '\s+', ' ', 'g')), '');
  v_id uuid;
begin
  if v_me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if num_nonnulls(p_place, p_google) <> 1 then raise exception 'one place at a time' using errcode = '22023'; end if;
  if not (
    exists (select 1 from visits v where v.user_id = v_me and v.place_id = p_place)
    or exists (
      select 1 from plan_stops s join plans p on p.id = s.plan_id
      where s.starts_at < now() and p.status <> 'cancelled' and is_plan_participant(p.id, v_me)
        and (s.place_id = p_place or (s.provider = 'google_places' and s.provider_place_id = p_google)))
  ) then
    raise exception 'only people who have been can rate a place' using errcode = '42501';
  end if;
  -- A comment is about a place. Links and ways to reach someone do not belong in it.
  if v_comment ~* '(https?:|www\.|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]|(^|\s)@[a-z0-9_.]{3,}|(\d[ -]?){8,})' then
    raise exception 'please leave out links, usernames and phone numbers' using errcode = '22023';
  end if;
  perform count_action(v_me, 'rate_place', 30, 'that is a lot of ratings for one day; try again tomorrow');
  if p_place is not null then
    insert into place_ratings as r (user_id, place_id, rating, comment, audience)
      values (v_me, p_place, p_rating, v_comment, coalesce(p_audience, 'friends'))
      on conflict (user_id, place_id) where place_id is not null
      do update set rating = excluded.rating, audience = excluded.audience, updated_at = now(),
        reviewed_at = case when r.comment is distinct from excluded.comment then null else r.reviewed_at end,
        comment = excluded.comment
      returning id into v_id;
  else
    insert into place_ratings as r (user_id, google_place_id, rating, comment, audience)
      values (v_me, p_google, p_rating, v_comment, coalesce(p_audience, 'friends'))
      on conflict (user_id, google_place_id) where google_place_id is not null
      do update set rating = excluded.rating, audience = excluded.audience, updated_at = now(),
        reviewed_at = case when r.comment is distinct from excluded.comment then null else r.reviewed_at end,
        comment = excluded.comment
      returning id into v_id;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.rate_place(int, text, text, uuid, text) from public, anon;
grant execute on function public.rate_place(int, text, text, uuid, text) to authenticated;

-- What this person may read about one place. `friend_id` is filled for friends only; for anyone
-- else there is no id, name, picture or exact day, just the words.
create or replace function public.place_reviews(p_place uuid default null, p_google text default null)
returns table (id uuid, rating smallint, comment text, mine boolean, friend_id uuid, audience text, hidden boolean, month date)
language sql stable security definer set search_path = public as $$
  select x.id, x.rating, x.comment, x.mine, case when x.friend then x.user_id end,
         case when x.mine then x.audience end, x.mine and x.hidden_at is not null,
         date_trunc('month', x.created_at at time zone 'Asia/Singapore')::date
  from (
    select r.*, r.user_id = auth.uid() as mine,
           exists (select 1 from friendships f where f.status = 'accepted'
                   and ((f.requester_id = auth.uid() and f.addressee_id = r.user_id)
                     or (f.requester_id = r.user_id and f.addressee_id = auth.uid()))) as friend
    from place_ratings r
    where (r.place_id = p_place or r.google_place_id = p_google) and rating_shown(r, auth.uid())
  ) x
  order by x.mine desc, x.friend desc, date_trunc('month', x.created_at) desc, x.id
  limit 50
$$;
revoke execute on function public.place_reviews(uuid, text) from public, anon;
grant execute on function public.place_reviews(uuid, text) to authenticated;

-- Averages once five different people have rated, and how many people hearted a place (without the
-- viewer and their friends) once three have. The number of raters is rounded down to fives, so a
-- new rating cannot be read off the change.
create or replace function public.place_signals(p_google text[] default '{}')
returns table (place_key text, average numeric, people int, hearts int)
language sql stable security definer set search_path = public as $$
  with rated as (
    select coalesce(r.place_id::text, r.google_place_id) as k, round(avg(r.rating), 1) as average,
           (count(*)::int / 5) * 5 as people
    from place_ratings r
    where r.hidden_at is null and (r.place_id is not null or r.google_place_id = any (coalesce(p_google, '{}')))
    group by 1 having count(*) >= 5
  ), hearted as (
    select h.place_id::text as k, count(*)::int as hearts
    from hearts h
    where h.user_id is distinct from auth.uid() and not exists (
      select 1 from friendships f where f.status = 'accepted'
        and ((f.requester_id = auth.uid() and f.addressee_id = h.user_id)
          or (f.requester_id = h.user_id and f.addressee_id = auth.uid())))
    group by 1 having count(*) >= 3
  )
  select coalesce(r.k, h.k), r.average, coalesce(r.people, 0), coalesce(h.hearts, 0)
  from rated r full join hearted h on h.k = r.k
$$;
revoke execute on function public.place_signals(text[]) from public;
grant execute on function public.place_signals(text[]) to anon, authenticated;

-- Places friends rated 4 or 5: part of "Your friends like".
create or replace function public.friend_ratings()
returns table (place_id uuid, friend_id uuid)
language sql stable security definer set search_path = public as $$
  select r.place_id, r.user_id from place_ratings r
  where r.place_id is not null and r.rating >= 4 and r.user_id <> auth.uid() and rating_shown(r, auth.uid())
    and exists (select 1 from friendships f where f.status = 'accepted'
                and ((f.requester_id = auth.uid() and f.addressee_id = r.user_id)
                  or (f.requester_id = r.user_id and f.addressee_id = auth.uid())))
$$;
revoke execute on function public.friend_ratings() from public, anon;
grant execute on function public.friend_ratings() to authenticated;

create or replace function public.report_rating(p_rating uuid, p_reason text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_me uuid := auth.uid(); r place_ratings;
begin
  if v_me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into r from place_ratings where id = p_rating for update;
  if r.id is null or r.user_id = v_me or not rating_shown(r, v_me) then
    raise exception 'that comment is not there any more' using errcode = 'P0002';
  end if;
  perform count_action(v_me, 'report_rating', 20, 'that is a lot of reports for one day; try again tomorrow');
  insert into rating_reports (rating_id, reporter_id, reason) values (r.id, v_me, p_reason)
    on conflict (rating_id, reporter_id) do nothing;
  -- Three different people, and no admin has looked at these words yet.
  if r.reviewed_at is null and (select count(*) from rating_reports where rating_id = r.id) >= 3 then
    update place_ratings set hidden_at = coalesce(hidden_at, now()) where id = r.id;
  end if;
end;
$$;
revoke execute on function public.report_rating(uuid, text) from public, anon;
grant execute on function public.report_rating(uuid, text) to authenticated;

create or replace function public.mute_rating_author(p_rating uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_me uuid := auth.uid(); r place_ratings;
begin
  if v_me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into r from place_ratings where id = p_rating;
  if r.id is null or r.user_id = v_me or not rating_shown(r, v_me) then
    raise exception 'that comment is not there any more' using errcode = 'P0002';
  end if;
  insert into rating_mutes (user_id, author_id) values (v_me, r.user_id) on conflict do nothing;
end;
$$;
revoke execute on function public.mute_rating_author(uuid) from public, anon;
grant execute on function public.mute_rating_author(uuid) to authenticated;

-- All or nothing: a list, or one at a time, would say who they were.
create or replace function public.clear_rating_mutes()
returns int language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  delete from rating_mutes where user_id = auth.uid();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.clear_rating_mutes() from public, anon;
grant execute on function public.clear_rating_mutes() to authenticated;

create or replace function public.admin_rating_reports()
returns table (id uuid, comment text, rating smallint, place text, author text, hidden boolean, reports int, reasons text[], last_report timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  return query
    select r.id, r.comment, r.rating, coalesce(p.name, 'A place on Google Maps'), a.username::text, r.hidden_at is not null,
           count(*)::int, array_agg(distinct x.reason), max(x.created_at)
    from rating_reports x join place_ratings r on r.id = x.rating_id
      join profiles a on a.id = r.user_id left join places p on p.id = r.place_id
    where r.reviewed_at is null
    group by r.id, p.name, a.username
    order by (r.hidden_at is not null) desc, count(*) desc, max(x.created_at);
end;
$$;
revoke execute on function public.admin_rating_reports() from public, anon;
grant execute on function public.admin_rating_reports() to authenticated;

-- Keep: shown again, and these words are not hidden automatically any more. Otherwise the words go
-- and the stars stay.
create or replace function public.moderate_rating(p_rating uuid, p_keep boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update place_ratings set hidden_at = null, reviewed_at = now(),
    comment = case when p_keep then comment end where id = p_rating;
  delete from rating_reports where rating_id = p_rating;
end;
$$;
revoke execute on function public.moderate_rating(uuid, boolean) from public, anon;
grant execute on function public.moderate_rating(uuid, boolean) to authenticated;

-- Popular means three different people, not two -------------------------------------------------------
create or replace function public.trending_ids(p_limit int default 12)
returns table (kind text, id uuid)
language sql stable security definer set search_path = public as $$
  with recent as (
    select 'place'::text as kind, h.place_id as id, count(distinct h.user_id) as people, max(h.created_at) as latest
      from hearts h join places p on p.id = h.place_id
      where h.created_at > now() - interval '30 days' and p.status = 'active' and p.name not like 'SAMPLE%'
      group by h.place_id
    union all
    select 'event', op.opportunity_id, count(distinct op.user_id), max(op.updated_at)
      from opportunity_participation op join opportunities o on o.id = op.opportunity_id
      where op.updated_at > now() - interval '30 days' and op.state in ('saved', 'interested', 'registered', 'applied')
        and o.status = 'published' and o.type <> 'project' and o.title not like 'SAMPLE%' and o.audience = 'public'
        and (o.starts_on is null
             or coalesce(o.ends_on, o.starts_on) >= (now() at time zone 'Asia/Singapore')::date)
      group by op.opportunity_id
  )
  select r.kind, r.id from recent r where r.people >= 3
    order by r.people desc, r.latest desc, r.id
    limit least(greatest(coalesce(p_limit, 12), 1), 30);
$$;

-- Drafts of a plan: a few places kept together. Private --------------------------------------------------
create table if not exists public.plan_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plan_drafts_user_idx on public.plan_drafts (user_id);
create table if not exists public.plan_draft_items (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.plan_drafts on delete cascade,
  place_id uuid references public.places on delete cascade,
  opportunity_id uuid references public.opportunities on delete cascade,
  added_at timestamptz not null default clock_timestamp(),
  check (num_nonnulls(place_id, opportunity_id) = 1)
);
create unique index if not exists plan_draft_items_place_key on public.plan_draft_items (draft_id, place_id) where place_id is not null;
create unique index if not exists plan_draft_items_event_key on public.plan_draft_items (draft_id, opportunity_id) where opportunity_id is not null;
create index if not exists plan_draft_items_place_idx on public.plan_draft_items (place_id);
create index if not exists plan_draft_items_event_idx on public.plan_draft_items (opportunity_id);
alter table public.plan_drafts enable row level security;
alter table public.plan_draft_items enable row level security;
revoke all on public.plan_drafts, public.plan_draft_items from public, anon, authenticated;
grant select, insert, delete on public.plan_drafts, public.plan_draft_items to authenticated;
grant all on public.plan_drafts, public.plan_draft_items to service_role;
drop policy if exists plan_drafts_own on public.plan_drafts;
create policy plan_drafts_own on public.plan_drafts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists plan_draft_items_own on public.plan_draft_items;
create policy plan_draft_items_own on public.plan_draft_items for all to authenticated
  using (exists (select 1 from public.plan_drafts d where d.id = draft_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.plan_drafts d where d.id = draft_id and d.user_id = auth.uid()));

-- Six places fill a day, and "Plan my day around these" keeps every one.
create or replace function public.plan_draft_limits()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'plan_drafts' then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text || 'drafts', 0));
    if (select count(*) from plan_drafts where user_id = new.user_id) >= 20 then
      raise exception 'you have 20 drafts; delete one first' using errcode = '54000';
    end if;
  else
    -- This runs before the row policy, so it checks the owner itself: a full draft must not answer a stranger.
    perform 1 from plan_drafts where id = new.draft_id and (user_id = auth.uid() or auth.uid() is null) for update;
    if not found then raise exception 'that draft is not there' using errcode = '42501'; end if;
    if (select count(*) from plan_draft_items where draft_id = new.draft_id) >= 6 then
      raise exception 'a draft holds up to 6 places' using errcode = '54000';
    end if;
    update plan_drafts set updated_at = now() where id = new.draft_id;
  end if;
  return new;
end;
$$;
revoke execute on function public.plan_draft_limits() from public, anon, authenticated;
drop trigger if exists plan_drafts_limit on public.plan_drafts;
create trigger plan_drafts_limit before insert on public.plan_drafts for each row execute function public.plan_draft_limits();
drop trigger if exists plan_draft_items_limit on public.plan_draft_items;
create trigger plan_draft_items_limit before insert on public.plan_draft_items for each row execute function public.plan_draft_limits();

-- A copy of your data -----------------------------------------------------------------------------------
alter function public.export_my_data() rename to export_my_data_v12;
revoke execute on function public.export_my_data_v12() from public, anon, authenticated;
grant execute on function public.export_my_data_v12() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v12() || jsonb_build_object(
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object('place', p.name, 'google_place_id', r.google_place_id,
         'rating', r.rating, 'comment', r.comment, 'shown_to', r.audience, 'on', r.created_at::date) order by r.created_at), '[]')
       from place_ratings r left join places p on p.id = r.place_id where r.user_id = auth.uid()),
    'plan_drafts', (select coalesce(jsonb_agg(jsonb_build_object('on', d.created_at::date, 'places',
         (select coalesce(jsonb_agg(coalesce(p.name, o.title) order by i.added_at), '[]') from plan_draft_items i
            left join places p on p.id = i.place_id left join opportunities o on o.id = i.opportunity_id
            where i.draft_id = d.id)) order by d.created_at), '[]')
       from plan_drafts d where d.user_id = auth.uid()),
    'comment_reports_made', (select count(*) from rating_reports where reporter_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

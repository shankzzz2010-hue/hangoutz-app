-- Limits on friend requests and new groups, a narrower view of people with a waiting request, and
-- no public access to guests' token hashes. Safe to run more than once.
-- Part 2 (20261228000002) then stops a waiting request from opening the whole profile; it is
-- separate so the website that reads `request_people()` can go live in between.

-- What each person did recently, for daily limits only. Rows are removed after two days.
create table if not exists public.action_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in ('friend_request', 'group')),
  created_at timestamptz not null default now()
);
create index if not exists action_log_user_idx on public.action_log (user_id, action, created_at);
alter table public.action_log enable row level security;
revoke all on public.action_log from anon, authenticated;
grant select, insert, delete on public.action_log to service_role;

-- Counts one action, or refuses it. The lock makes simultaneous requests queue, so a burst cannot
-- slip past the count. Cancelling a request does not give the day's allowance back.
create or replace function public.count_action(p_user uuid, p_action text, p_per_day int, p_message text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || p_action, 0));
  delete from action_log where user_id = p_user and created_at < now() - interval '2 days';
  if (select count(*) from action_log where user_id = p_user and action = p_action
        and created_at > now() - interval '24 hours') >= p_per_day then
    raise exception '%', p_message using errcode = '54000';
  end if;
  insert into action_log (user_id, action) values (p_user, p_action);
end;
$$;
revoke execute on function public.count_action(uuid, text, int, text) from public, anon, authenticated;

create or replace function public.limit_friend_requests()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'pending' or auth.uid() is null then return new; end if;
  -- Asking the same person again changes nothing, so it does not count.
  if exists (select 1 from friendships
             where requester_id = new.requester_id and addressee_id = new.addressee_id) then
    return new;
  end if;
  perform count_action(new.requester_id, 'friend_request', 20,
    'that is 20 friend requests today; try again tomorrow');
  if (select count(*) from friendships
        where requester_id = new.requester_id and status = 'pending') >= 50 then
    raise exception '50 of your friend requests are still waiting; cancel some or wait for answers'
      using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke execute on function public.limit_friend_requests() from public, anon, authenticated;
drop trigger if exists friendships_limit on public.friendships;
create trigger friendships_limit before insert on public.friendships
  for each row execute function public.limit_friend_requests();

create or replace function public.limit_groups()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  perform count_action(new.owner_id, 'group', 10, 'that is 10 new groups today; try again tomorrow');
  if (select count(*) from groups where owner_id = new.owner_id) >= 50 then
    raise exception 'you already own 50 groups; delete one first' using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke execute on function public.limit_groups() from public, anon, authenticated;
drop trigger if exists groups_limit on public.groups;
create trigger groups_limit before insert on public.groups
  for each row execute function public.limit_groups();

-- While a request is waiting, each side sees only the other's username, display name and picture.
create or replace function public.request_people()
returns table (id uuid, username text, display_name text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.avatar_url
  from friendships f
  join profiles p on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where f.status = 'pending' and auth.uid() in (f.requester_id, f.addressee_id)
    and not is_blocked_between(f.requester_id, f.addressee_id);
$$;
revoke execute on function public.request_people() from public, anon;
grant execute on function public.request_people() to authenticated, service_role;

-- A guest's token hash identifies their browser. Only server functions need it.
revoke select on public.plan_voters from anon, authenticated;
grant select (id, plan_id, user_id, display_name, created_at, role) on public.plan_voters
  to anon, authenticated;

notify pgrst, 'reload schema';

-- Status notes (founder request 2026-12-16): one short note per person, like "Hidden gem: the
-- rooftop at Pinnacle@Duxton", shown to their accepted friends for 24 hours. Optional link to a
-- place. Friends only: never public, never to strangers, hidden both ways once either person
-- blocks the other. Posting again replaces your note; deleting removes it at once.

create table public.status_notes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('hidden_gem', 'good_value', 'going', 'tip', 'free')),
  body text not null check (char_length(btrim(body)) between 1 and 60),
  place_id uuid references public.places (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  check (expires_at > created_at and expires_at <= created_at + interval '24 hours')
);

alter table public.status_notes enable row level security;

-- Your own note always (so insert ... returning works); friends' notes while they last.
create policy status_notes_select on public.status_notes for select to authenticated
  using (
    user_id = auth.uid()
    or (
      expires_at > now()
      and public.are_friends(auth.uid(), user_id)
      and not public.is_blocked_between(auth.uid(), user_id)
    )
  );
create policy status_notes_insert on public.status_notes for insert to authenticated
  with check (user_id = auth.uid());
create policy status_notes_update on public.status_notes for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy status_notes_delete on public.status_notes for delete to authenticated
  using (user_id = auth.uid());

-- Posting again restarts the 24 hours, whatever the client sends.
create or replace function public.status_notes_stamp()
returns trigger language plpgsql set search_path = public as $$
begin
  new.created_at := now();
  new.expires_at := now() + interval '24 hours';
  new.body := btrim(new.body);
  return new;
end $$;
revoke execute on function public.status_notes_stamp() from public, anon, authenticated;
create trigger status_notes_stamp before insert or update on public.status_notes
  for each row execute function public.status_notes_stamp();

create trigger status_notes_no_profanity before insert or update on public.status_notes
  for each row execute function public.reject_profanity('body');

grant select, insert, update, delete on public.status_notes to authenticated, service_role;
revoke all on public.status_notes from anon;

-- Old notes are dead weight: the nightly job clears them (they are already hidden after 24 h).
create or replace function public.purge_status_notes()
returns integer language sql security definer set search_path = public as $$
  with gone as (delete from status_notes where expires_at < now() - interval '1 day' returning 1)
  select count(*)::int from gone;
$$;
revoke execute on function public.purge_status_notes() from public, anon, authenticated;
grant execute on function public.purge_status_notes() to service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- 03:53 Singapore time, daily.
    perform cron.schedule('purge-status-notes', '53 19 * * *', 'select public.purge_status_notes()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end;
$$;

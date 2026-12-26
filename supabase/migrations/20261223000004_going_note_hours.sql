-- "Going now" notes last 3 hours (founder brief 2026-12-17, P1 "safe Going Now"; ADR-049
-- addendum). A going note says where someone is about to be; keeping it for a day would leave
-- stale whereabouts on show. Other notes keep their 24 hours. Friends-only, as before.
-- Keep in step with GOING_NOTE_HOURS in packages/shared/src/notes.ts.

create or replace function public.status_notes_stamp()
returns trigger language plpgsql set search_path = public as $$
begin
  new.created_at := now();
  new.expires_at := now() + case when new.kind = 'going' then interval '3 hours'
                                 else interval '24 hours' end;
  new.body := btrim(new.body);
  return new;
end $$;
revoke execute on function public.status_notes_stamp() from public, anon, authenticated;

-- Going notes already posted under the old rule end 3 hours after they were posted.
update public.status_notes
   set expires_at = least(expires_at, created_at + interval '3 hours')
 where kind = 'going';

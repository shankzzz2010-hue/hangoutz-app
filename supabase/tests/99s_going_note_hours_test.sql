-- "Going now" notes last 3 hours; other notes 24 (migration 20261223000004).
begin;

select tests.as_owner();
create temp table u on commit drop as select tests.make_user('gn_aisha') as aisha;
grant select on u to authenticated, anon;

select tests.login((select aisha from u));
insert into status_notes (user_id, kind, body, expires_at)
  values ((select aisha from u), 'going', 'Heading to the library', now() + interval '24 hours');
select tests.ok(
  (select expires_at <= now() + interval '3 hours' from status_notes where user_id = (select aisha from u)),
  'a going-now note lasts at most 3 hours, whatever the client sends');
update status_notes set kind = 'tip', body = 'Try the kaya toast' where user_id = (select aisha from u);
select tests.ok(
  (select expires_at > now() + interval '23 hours' from status_notes where user_id = (select aisha from u)),
  'changing it to another kind gives the usual 24 hours');
update status_notes set kind = 'going', body = 'Off to the beach' where user_id = (select aisha from u);
select tests.ok(
  (select expires_at <= now() + interval '3 hours' from status_notes where user_id = (select aisha from u)),
  'changing it back to going now shortens it to 3 hours');
select tests.ok(not has_function_privilege('authenticated', 'public.status_notes_stamp()', 'execute'),
  'the stamping function is not callable by API users');

rollback;

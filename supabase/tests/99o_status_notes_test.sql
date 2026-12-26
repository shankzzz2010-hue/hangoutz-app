-- Status notes: friends only, 24 hours, one per person (migration 20261222000006).
begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('sn_aisha') as aisha,
  tests.make_user('sn_ben') as ben,
  tests.make_user('sn_chloe') as chloe;
grant select on u to authenticated, anon;
insert into friendships (requester_id, addressee_id, status)
  values ((select aisha from u), (select ben from u), 'accepted');

select tests.login((select aisha from u));
create temp table made on commit drop as
  with x as (
    insert into status_notes (user_id, kind, body)
    values ((select aisha from u), 'hidden_gem', '  Rooftop at Pinnacle, free at sunset ')
    returning body)
  select body from x;
select tests.ok((select body from made) = 'Rooftop at Pinnacle, free at sunset',
  'you can post a note and read it straight back (trimmed)');
select tests.throws(
  format('insert into status_notes (user_id, kind, body) values (%L, ''tip'', ''hi'')', (select ben from u)),
  'you cannot post a note as someone else');
select tests.throws(
  format('update status_notes set body = %L where user_id = %L', repeat('x', 61), (select aisha from u)),
  'notes are at most 60 characters', '23514');
select tests.throws(
  format('update status_notes set kind = ''rant'' where user_id = %L', (select aisha from u)),
  'only the listed kinds', '23514');
select tests.throws(
  format('insert into status_notes (user_id, kind, body) values (%L, ''tip'', ''second'')', (select aisha from u)),
  'one note per person (posting again is an update)', '23505');
update status_notes set body = 'Good value: $3 kopi set', kind = 'good_value',
  expires_at = now() + interval '30 days' where user_id = (select aisha from u);
select tests.ok(
  (select expires_at <= now() + interval '24 hours' from status_notes where user_id = (select aisha from u)),
  'a note never lasts more than 24 hours, whatever the client sends');

select tests.login((select ben from u));
select tests.ok((select count(*) from status_notes where user_id = (select aisha from u)) = 1,
  'a friend sees your note');
update status_notes set body = 'hacked' where user_id = (select aisha from u);
delete from status_notes where user_id = (select aisha from u);
select tests.ok((select body from status_notes where user_id = (select aisha from u)) = 'Good value: $3 kopi set',
  'a friend can neither change nor delete your note');

select tests.login((select chloe from u));
select tests.ok((select count(*) from status_notes) = 0, 'a stranger sees no notes');

select tests.as_anon();
select tests.throws('select * from status_notes', 'anon cannot read notes', '42501');

-- Expired notes disappear for friends; your own stays visible to you.
select tests.as_owner();
alter table status_notes disable trigger status_notes_stamp;
update status_notes set created_at = now() - interval '2 days', expires_at = now() - interval '1 day'
  where user_id = (select aisha from u);
alter table status_notes enable trigger status_notes_stamp;
select tests.login((select ben from u));
select tests.ok((select count(*) from status_notes) = 0, 'an expired note is hidden from friends');
select tests.login((select aisha from u));
select tests.ok((select count(*) from status_notes) = 1, 'you still see your own expired note');

-- Blocking hides notes both ways.
select tests.as_owner();
update status_notes set body = 'back' where user_id = (select aisha from u);
update friendships set status = 'blocked'
  where requester_id = (select aisha from u) and addressee_id = (select ben from u);
select tests.login((select ben from u));
select tests.ok((select count(*) from status_notes) = 0, 'once blocked, the note is hidden');

select tests.login((select aisha from u));
select tests.throws(
  format('update status_notes set body = %L where user_id = %L', 'you are a fuck', (select aisha from u)),
  'the profanity filter covers notes', '22023');
delete from status_notes where user_id = (select aisha from u);
select tests.ok((select count(*) from status_notes) = 0, 'you can delete your note');

select tests.ok(has_table_privilege('authenticated', 'public.status_notes', 'select, insert, update, delete'),
  'signed-in users have the table grants they need');
select tests.ok(not has_table_privilege('anon', 'public.status_notes', 'select'), 'anon has none');
select tests.ok(not has_function_privilege('authenticated', 'public.purge_status_notes()', 'execute'),
  'only the nightly job purges');

rollback;

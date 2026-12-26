-- The relationship helpers answer API callers only about themselves (migration 20261222000005).
begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('rh_aisha') as aisha,
  tests.make_user('rh_ben') as ben,
  tests.make_user('rh_chloe') as chloe;
grant select on u to authenticated, anon;
insert into friendships (requester_id, addressee_id, status)
  values ((select aisha from u), (select ben from u), 'accepted');
insert into admins (user_id) values ((select ben from u));

select tests.login((select aisha from u));
select tests.ok(are_friends((select aisha from u), (select ben from u)),
  'you can still ask whether you are friends with someone');
select tests.ok(are_friends((select ben from u), (select aisha from u)),
  'either argument order works for yourself');
select tests.ok(not is_blocked_between((select aisha from u), (select chloe from u)),
  'you can still ask whether a block involves you');
select tests.ok(is_admin() is false, 'is_admin() answers for yourself');

select tests.login((select chloe from u));
select tests.throws(format('select are_friends(%L, %L)', (select aisha from u), (select ben from u)),
  'a stranger cannot ask whether two other people are friends', '42501');
select tests.throws(format('select is_blocked_between(%L, %L)', (select aisha from u), (select ben from u)),
  'a stranger cannot ask whether two other people blocked each other', '42501');
select tests.ok(not is_admin((select ben from u)), 'is_admin(someone else) reveals nothing');
select tests.ok(not is_plan_participant(gen_random_uuid(), (select ben from u)),
  'is_plan_participant(someone else) reveals nothing');
select tests.ok(not can_access_conversation(gen_random_uuid(), (select ben from u)),
  'can_access_conversation(someone else) reveals nothing');

select tests.as_anon();
select tests.throws(format('select are_friends(%L, %L)', (select aisha from u), (select ben from u)),
  'anon cannot ask about friendships', '42501');
select tests.ok(not is_admin((select ben from u)), 'anon learns nothing from is_admin');

-- Admins still work for themselves, and the owner (cron, migrations) keeps the full answer.
select tests.login((select ben from u));
select tests.ok(is_admin(), 'an admin is still an admin to themselves');
select tests.as_owner();
select tests.ok(are_friends((select aisha from u), (select ben from u)),
  'the database owner still gets the full answer');
select tests.ok(is_admin((select ben from u)), 'is_admin(uid) still works for the owner');

rollback;

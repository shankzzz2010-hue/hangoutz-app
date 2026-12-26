begin;

select tests.as_owner();
select tests.activate_samples(5);
create temp table u on commit drop as select
  tests.make_user('aisha') as aisha,
  tests.make_user('ben') as ben,
  tests.make_user('chloe') as chloe,
  tests.make_user('dan') as dan,
  tests.make_user('eve') as eve;
grant select on u to authenticated;
insert into friendships values
  ((select aisha from u), (select ben from u), 'accepted'),
  ((select aisha from u), (select chloe from u), 'accepted'),
  ((select ben from u), (select dan from u), 'accepted'),
  ((select chloe from u), (select eve from u), 'accepted');
create temp table pl (id uuid, share_code text) on commit drop;
grant all on pl to authenticated;

-- A one-place plan from a mutual heart, guest list decided by vote ---------------------------
select tests.login((select aisha from u));
insert into pl select * from create_plan('Kopi run', null, null, null, null, null, null,
  array[(select ben from u), (select chloe from u)],
  jsonb_build_array(jsonb_build_object('place_id', tests.place(1))), 'vote');
select tests.eq((select count(*) from plan_options where plan_id = (select id from pl)), 1,
  'a plan can have a single place');
select tests.ok((select guest_list_mode from plans where id = (select id from pl)) = 'vote',
  'guest list mode is stored');
select tests.throws(format('select create_plan(%L, null, null, null, null, null, null, null, %L)',
  'Empty', '[]'), 'a plan still needs at least one place', '22023');

-- Ben (in the plan) suggests his friend Dan. 3 people are in: Ben's yes is 1 of 3, not enough.
select tests.login((select ben from u));
select tests.ok((select nominate_for_plan((select id from pl), (select dan from u))) = 'open',
  'a nomination starts open');
select tests.throws(format('select nominate_for_plan(%L, %L)', (select id from pl), (select eve from u)),
  'you can only suggest your own friends', '42501');
select tests.login((select dan from u));
select tests.eq((select count(*) from plans), 0, 'a nominee does not see the plan yet');
select tests.throws(format('select vote_nomination(%L, %L, true)', (select id from pl), (select dan from u)),
  'outsiders cannot vote on who joins', '42501');

-- Chloe approves: 2 of 3 is a majority, so Dan is in.
select tests.login((select chloe from u));
select tests.eq((select count(*) from plan_nominations), 1, 'everyone in the plan sees the nomination');
select tests.ok((select vote_nomination((select id from pl), (select dan from u), true)) = 'added',
  'a majority adds the nominee');
select tests.login((select dan from u));
select tests.eq((select count(*) from plans), 1, 'once added, the nominee sees the plan');
select tests.throws(format('select vote_nomination(%L, %L, false)', (select id from pl), (select dan from u)),
  'a decided nomination cannot be re-voted', '22023');

-- Chloe suggests Eve; Aisha and Ben say no: rejected (2 of 4).
select tests.login((select chloe from u));
select nominate_for_plan((select id from pl), (select eve from u));
select tests.login((select aisha from u));
select vote_nomination((select id from pl), (select eve from u), false);
select tests.login((select ben from u));
select tests.ok((select vote_nomination((select id from pl), (select eve from u), false)) = 'rejected',
  'half or more saying no rejects the nominee');
select tests.login((select eve from u));
select tests.eq((select count(*) from plans), 0, 'a rejected nominee never sees the plan');

-- Creator-picks mode: only the organiser adds people, directly.
select tests.login((select aisha from u));
delete from pl;
insert into pl select * from create_plan('Aisha decides', null, null, null, null, null, null,
  array[(select ben from u)], jsonb_build_array(jsonb_build_object('place_id', tests.place(2))));
select tests.login((select ben from u));
select tests.throws(format('select nominate_for_plan(%L, %L)', (select id from pl), (select dan from u)),
  'in creator mode only the organiser adds people', '42501');
select tests.login((select aisha from u));
select tests.ok((select nominate_for_plan((select id from pl), (select chloe from u))) = 'added',
  'the organiser adds a friend directly');
select tests.eq((select count(*) from plan_people((select id from pl))), 3,
  'plan_people lists the organiser, the invitee and the new member');
select tests.login((select eve from u));
select tests.eq((select count(*) from plan_people((select id from pl))), 0,
  'outsiders get nobody from plan_people');
select tests.login((select aisha from u));

-- Self-service data export
select tests.ok((select export_my_data() -> 'account' ->> 'username') = 'aisha',
  'export_my_data returns my own account');
select tests.as_anon();
select tests.throws('select export_my_data()', 'signed-out callers cannot export', '42501');

rollback;

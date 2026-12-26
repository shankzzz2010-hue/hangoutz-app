begin;

select tests.as_owner();
select tests.activate_samples(10);
create temp table u on commit drop as select
  tests.make_user('aisha') as aisha,
  tests.make_user('ben') as ben,
  tests.make_user('chloe') as chloe;
grant select on u to authenticated, anon, service_role;
insert into friendships values ((select aisha from u), (select ben from u), 'accepted');

create temp table opts on commit drop as select jsonb_build_array(
  jsonb_build_object('place_id', tests.place(1), 'score', 4.2),
  jsonb_build_object('place_id', tests.place(2), 'score', 3.1),
  jsonb_build_object('place_id', tests.place(3), 'score', null)) as j;
grant select on opts to authenticated;
create temp table pl (id uuid, share_code text) on commit drop;
grant all on pl to authenticated, anon, service_role;

-- Creating ------------------------------------------------------------------------------------
select tests.login((select aisha from u));
select tests.throws(
  format('select create_plan(''No places'', null, null, null, null, null, null, null, %L)',
         '[]'::jsonb),
  'a plan needs at least one place', '22023');
select tests.throws(
  format('select create_plan(''Hidden'', null, null, null, null, null, null, null, %L)',
         jsonb_build_array(jsonb_build_object('place_id', tests.place(1)),
                           jsonb_build_object('place_id', tests.place(25)))),
  'hidden places cannot be added to a plan', '22023');
select tests.throws(
  format('select create_plan(''Strangers'', null, null, null, null, null, null, array[%L]::uuid[], %L)',
         (select chloe from u), (select j from opts)),
  'you can only invite friends', '42501');

insert into pl select * from create_plan('Saturday hangout', now() + interval '2 days', null, 2,
  array['Clementi'], array['under_10'], null, array[(select ben from u)], (select j from opts));
select tests.ok((select share_code ~ '^[0-9A-Za-z]{8}$' from pl), 'share code is 8 base62 chars');
select tests.eq((select count(*) from plan_options where plan_id = (select id from pl)), 3,
  'options are stored in order');
select tests.eq((select position from plan_options where place_id = tests.place(2)), 2,
  'option positions follow the submitted order');
select tests.throws(
  format('insert into plans (creator_id, title, share_code) values (%L, ''Direct'', ''AAAAAAAA'')', (select aisha from u)),
  'plans can only be created through create_plan', '42501');

-- Reading -------------------------------------------------------------------------------------
select tests.login((select ben from u));
select tests.eq((select count(*) from plans), 1, 'an invited friend can see the plan');

select tests.login((select chloe from u));
select tests.eq((select count(*) from plans), 0, 'a stranger cannot see the plan');
select tests.eq((select count(*) from plan_options), 0, 'a stranger cannot see its options');

select tests.as_anon();
select tests.eq((select count(*) from plans), 0, 'anon cannot list plans');
select tests.eq((select count(*) from plan_voters), 0, 'anon cannot list voters');
select tests.throws(format('select get_plan_public(%L)', (select share_code from pl)),
  'anon cannot call get_plan_public directly (only via the edge function)', '42501');
select tests.throws(
  format('select cast_vote_as_guest(%L, %L, ''Guest'', %L)', (select share_code from pl), repeat('a', 64),
         jsonb_build_array(jsonb_build_object('place_id', tests.place(1), 'value', 1))),
  'anon cannot call cast_vote_as_guest directly (only via the rate-limited edge function)', '42501');
select tests.throws(
  format('insert into votes (voter_id, plan_id, place_id, value) values (gen_random_uuid(), %L, %L, 1)',
         (select id from pl), tests.place(1)),
  'nobody writes votes directly', '42501');

select tests.login((select chloe from u));
select tests.throws(format('select get_plan_public(%L)', (select share_code from pl)),
  'signed-in users cannot call get_plan_public directly either', '42501');

-- Guest voting through the service role (what the edge function does) ---------------------------
select tests.as_service();
select cast_vote_as_guest((select share_code from pl), repeat('a', 64), 'Wei Ling',
  jsonb_build_array(jsonb_build_object('place_id', tests.place(1), 'value', 1),
                    jsonb_build_object('place_id', tests.place(2), 'value', 0)),
  array[tests.place(1), tests.place(9)]);
select tests.eq((select count(*) from votes where place_id = tests.place(1) and value = 1),
  1, 'a guest vote is stored');
select tests.ok((select display_name from plan_voters where plan_id = (select id from pl)) = 'Wei Ling',
  'the guest is a voter under their display name');
select tests.ok(position((select aisha from u)::text in get_plan_public((select share_code from pl))::text) = 0,
  'the public view contains no user ids');
select tests.ok((get_plan_public((select share_code from pl), repeat('a', 64)) ->> 'my_name') = 'Wei Ling',
  'a returning guest is recognised');

select cast_vote_as_guest((select share_code from pl), repeat('a', 64), 'Wei Ling',
  jsonb_build_array(jsonb_build_object('place_id', tests.place(1), 'value', -1)));
select tests.eq((select count(*) from votes where place_id = tests.place(1) and value = -1),
  1, 'voting again changes your vote instead of adding one');
select tests.eq((select count(*) from plan_voters where plan_id = (select id from pl)), 1,
  'one guest is one voter');
select tests.eq((select count(*) from guest_hearts), 1,
  'guest hearts are kept only for this plan''s places');
select tests.throws(
  format('select cast_vote_as_guest(%L, %L, ''X'', %L)', (select share_code from pl), repeat('b', 64),
         jsonb_build_array(jsonb_build_object('place_id', tests.place(9), 'value', 1))),
  'you cannot vote on a place that is not in the plan', '22023');
select tests.throws(
  format('select cast_vote_as_guest(%L, %L, ''X'', %L)', (select share_code from pl), repeat('b', 64),
         jsonb_build_array(jsonb_build_object('place_id', tests.place(1), 'value', 5))),
  'votes must be -1, 0 or 1', '22023');
select tests.throws(
  format('select cast_vote_as_guest(%L, %L, %L, %L)', (select share_code from pl), repeat('b', 64), repeat('n', 31),
         jsonb_build_array(jsonb_build_object('place_id', tests.place(1), 'value', 1))),
  'display names longer than 30 characters are rejected', '22023');

-- Signed-in voting --------------------------------------------------------------------------------
select tests.login((select chloe from u));
select cast_vote_as_user((select share_code from pl), 'Chloe',
  jsonb_build_array(jsonb_build_object('place_id', tests.place(1), 'value', 1)));
select tests.eq((select count(*) from plans), 1,
  'voting through the link makes the plan visible to that signed-in voter');
select tests.eq((select count(*) from votes), 3, 'participants can read the live tally (2 guest votes + 1 own)');

-- Locking -------------------------------------------------------------------------------------
select tests.login((select ben from u));
select tests.throws(format('select lock_plan(%L, %L)', (select id from pl), tests.place(1)),
  'only the creator can lock', '42501');
select tests.throws('update plans set status = ''cancelled''',
  'participants cannot change the plan status', '42501');
update plans set title = 'Ben was here';
select tests.as_owner();
select tests.eq((select count(*) from plans where title = 'Ben was here'), 0,
  'participants cannot rename someone else''s plan');

select tests.login((select aisha from u));
select tests.throws('update plans set status = ''locked''',
  'status can only change through lock_plan / cancel_plan', '42501');
update plans set title = 'Saturday supper';
select tests.eq((select count(*) from plans where title = 'Saturday supper'), 1,
  'the creator can rename the plan');
select tests.throws(format('select lock_plan(%L, %L)', (select id from pl), tests.place(9)),
  'you can only lock one of the plan''s options', '22023');
select lock_plan((select id from pl), tests.place(1));
select tests.eq((select count(*) from plans where status = 'locked' and locked_place_id = tests.place(1)), 1,
  'the creator locks the winner');

select tests.as_service();
select tests.throws(
  format('select cast_vote_as_guest(%L, %L, ''Late'', %L)', (select share_code from pl), repeat('c', 64),
         jsonb_build_array(jsonb_build_object('place_id', tests.place(2), 'value', 1))),
  'a guest cannot vote on a locked plan', '22023');

-- Locking needs at least one vote; deadlines close voting.
select tests.login((select aisha from u));
truncate pl;
insert into pl select * from create_plan('Quiet plan', null, now() - interval '1 minute', null,
  null, null, null, null, (select j from opts));
select tests.throws(format('select lock_plan(%L, %L)', (select id from pl), tests.place(1)),
  'you cannot lock before anyone votes', '22023');
select tests.as_service();
select tests.throws(
  format('select cast_vote_as_guest(%L, %L, ''Late'', %L)', (select share_code from pl), repeat('d', 64),
         jsonb_build_array(jsonb_build_object('place_id', tests.place(1), 'value', 1))),
  'votes after the deadline are rejected', '22023');

-- Claiming guest votes after sign-up ------------------------------------------------------------
select tests.as_owner();
truncate pl;
select tests.login((select aisha from u));
insert into pl select * from create_plan('Claim test', null, null, null, null, null, null, null,
  (select j from opts));
select tests.as_service();
select cast_vote_as_guest((select share_code from pl), repeat('e', 64), 'New friend',
  jsonb_build_array(jsonb_build_object('place_id', tests.place(1), 'value', 1),
                    jsonb_build_object('place_id', tests.place(2), 'value', -1)),
  array[tests.place(3)]);

select tests.as_owner();
create temp table newbie on commit drop as select tests.make_user('newbie') as id;
grant select on newbie to service_role, authenticated, anon;
select tests.as_service();
select tests.ok(claim_guest((select id from newbie), repeat('e', 64)) = '{"plans": 1, "hearts": 1}'::jsonb,
  'claim_guest reports what it moved');
select tests.eq((select count(*) from plan_voters where user_id = (select id from newbie)), 1,
  'the guest voter row now belongs to the new account');
select tests.eq((select count(*) from plan_voters where guest_token_hash = repeat('e', 64)), 0,
  'the guest token no longer works after claiming');
select tests.eq((select count(*) from hearts where user_id = (select id from newbie)), 1,
  'guest hearts became real hearts');
select tests.login((select id from newbie));
select tests.eq((select count(*) from plans), 1, 'the claimed plan is visible in the new account');
select tests.as_anon();
select tests.throws(format('select claim_guest(%L, %L)', (select id from newbie), repeat('e', 64)),
  'anon cannot call claim_guest directly', '42501');

-- Rate limiting ---------------------------------------------------------------------------------
select tests.as_service();
select tests.eq((select count(*) from generate_series(1, 30) where hit_rate_limit('ip:1.2.3.4', 30, 600)),
  30, 'the first 30 requests in a window are allowed');
select tests.ok(not hit_rate_limit('ip:1.2.3.4', 30, 600), 'the 31st request is refused');
select tests.ok(hit_rate_limit('ip:5.6.7.8', 30, 600), 'limits are per key');

-- Account deletion keeps tallies but removes the name -------------------------------------------
select tests.as_owner();
delete from auth.users where id = (select id from newbie);
select tests.eq((select count(*) from plan_voters where display_name = 'Former member'), 1,
  'deleting an account anonymises their votes');
select tests.eq((select count(*) from hearts where user_id = (select id from newbie)), 0,
  'deleting an account deletes their hearts');

rollback;

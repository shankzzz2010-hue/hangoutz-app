begin;

select tests.as_owner();
select tests.activate_samples(5);
create temp table u on commit drop as select
  tests.make_user('aisha') as aisha,
  tests.make_user('ben') as ben,
  tests.make_user('chloe') as chloe,
  tests.make_user('dan') as dan,
  tests.make_user('zed') as zed;
grant select on u to anon, authenticated, service_role;
insert into friendships values
  ((select aisha from u), (select ben from u), 'accepted'),
  ((select aisha from u), (select chloe from u), 'accepted'),
  ((select aisha from u), (select dan from u), 'accepted');
create temp table pl (id uuid, share_code text) on commit drop;
create temp table sg (id uuid) on commit drop;
grant all on pl, sg to anon, authenticated, service_role;

-- Create a timeline plan --------------------------------------------------------------------------
select tests.login((select aisha from u));
select tests.throws($$select create_timeline_plan('Empty', null, null, null, null, '[]', 'creator')$$,
  'a plan needs at least one stop', '22023');
select tests.throws(format($$select create_timeline_plan('Far', null, null, null, null, %L, 'creator')$$,
  jsonb_build_array(jsonb_build_object('location', jsonb_build_object('name', 'Tokyo', 'lat', 35.6, 'lng', 139.7)))),
  'custom locations must be in Singapore', '22023');
insert into pl select * from create_timeline_plan('Saturday', null, 2, null,
  array[(select ben from u), (select chloe from u), (select dan from u)],
  jsonb_build_array(
    jsonb_build_object('starts_at', '2027-01-09T06:00:00Z',
      'location', jsonb_build_object('place_id', tests.place(1), 'name', 'ignored')),
    jsonb_build_object('starts_at', '2027-01-09T09:00:00Z',
      'location', jsonb_build_object('name', 'Jurong Lake Gardens', 'address', 'Yuan Ching Rd',
                                     'lat', 1.3405, 'lng', 103.7290),
      'note', 'Bring water')),
  'creator');
select tests.eq((select count(*) from plan_stops where plan_id = (select id from pl)), 2,
  'both stops are saved');
select tests.ok((select name from plan_stops where position = 1 and plan_id = (select id from pl))
  = (select name from places where id = tests.place(1)),
  'a catalogue stop uses the catalogue name, not the client''s');
select tests.ok((select starts_at from plans where id = (select id from pl)) = '2027-01-09T06:00:00Z',
  'plan start is the earliest stop');
-- Since migration 20261223000002 there is no automatic deadline: answers stay open until the
-- organiser confirms, and a passed deadline no longer makes a plan look failed.
select tests.ok((select vote_deadline is null from plans where id = (select id from pl)),
  'a plan has no deadline unless the organiser sets one');
select tests.eq((select count(*) from plan_responses where plan_id = (select id from pl) and value = 'yes'), 1,
  'the organiser is in from the start');
select tests.throws('insert into plan_stops (plan_id, position, name) select id, 9, ''x'' from pl',
  'nobody writes stops directly', '42501');

-- Answers -----------------------------------------------------------------------------------------
select tests.login((select ben from u));
select respond_to_plan((select share_code from pl), 'yes');
select tests.login((select chloe from u));
select respond_to_plan((select share_code from pl), 'no');
select tests.throws(format('select respond_to_plan(%L, ''sometime'')', (select share_code from pl)),
  'answers are going, interested, maybe or can''t make it', '22023');
select tests.eq((select count(*) from plan_responses where plan_id = (select id from pl)), 3,
  'three people answered');
select tests.login((select dan from u));
select tests.throws(format($$select suggest_plan_change(%L, 'remove', %L, null, null)$$,
  (select share_code from pl), (select id from plan_stops where position = 2 and plan_id = (select id from pl))),
  'you answer before you suggest', '42501');

-- Suggest an edit: majority of 3 answers is 2 ----------------------------------------------------
select tests.login((select chloe from u));
insert into sg select id from plan_stops where false; -- keep sg empty
select tests.ok(suggest_plan_change((select share_code from pl), 'edit',
  (select id from plan_stops where position = 1 and plan_id = (select id from pl)),
  jsonb_build_object('starts_at', '2027-01-09T08:00:00Z'), 'I can only make it after 4') = 'open',
  'one agree out of three answers is not yet a majority');
insert into sg select id from plan_suggestions where plan_id = (select id from pl);
select tests.login((select ben from u));
select tests.ok(vote_plan_suggestion((select id from sg), true) = 'applied',
  'the second agree applies the change');
select tests.ok((select starts_at from plan_stops where position = 1 and plan_id = (select id from pl))
  = '2027-01-09T08:00:00Z', 'the stop time changed');
select tests.ok((select note from plan_stops where position = 2 and plan_id = (select id from pl)) = 'Bring water',
  'the other stop is untouched');
select tests.ok((select starts_at from plans where id = (select id from pl)) = '2027-01-09T08:00:00Z',
  'plan start follows the edit');
select tests.ok(vote_plan_suggestion((select id from sg), false) = 'applied',
  'an applied change stays applied');

-- A rejected suggestion ---------------------------------------------------------------------------
select tests.login((select ben from u));
select tests.ok(suggest_plan_change((select share_code from pl), 'remove',
  (select id from plan_stops where position = 2 and plan_id = (select id from pl)), null, null) = 'open',
  'ben suggests dropping the gardens');
select tests.login((select aisha from u));
select tests.ok(vote_plan_suggestion((select id from plan_suggestions where kind = 'remove'), false) = 'open',
  'one disagree is not decisive yet');
select tests.login((select chloe from u));
select tests.ok(vote_plan_suggestion((select id from plan_suggestions where kind = 'remove'), false) = 'rejected',
  'once a majority is impossible, the suggestion is rejected');
select tests.eq((select count(*) from plan_stops where plan_id = (select id from pl)), 2,
  'the stop was not removed');

-- Add a stop --------------------------------------------------------------------------------------
select tests.login((select aisha from u));
select suggest_plan_change((select share_code from pl), 'add', null,
  jsonb_build_object('starts_at', '2027-01-09T12:00:00Z', 'position', 2,
    'location', jsonb_build_object('place_id', tests.place(2))), 'Dinner after?');
select tests.login((select ben from u));
select tests.ok(vote_plan_suggestion((select id from plan_suggestions where kind = 'add'), true) = 'applied',
  'adding a stop applies with a majority');
select tests.ok((select place_id from plan_stops where position = 2 and plan_id = (select id from pl)) = tests.place(2),
  'the new stop goes where it was suggested');
select tests.eq((select position from plan_stops where name = 'Jurong Lake Gardens'), 3,
  'later stops move down');

-- The app's read -----------------------------------------------------------------------------------
select tests.login((select ben from u));
select tests.ok((get_plan_timeline((select id from pl)) ->> 'my_response') = 'yes',
  'the app read includes my answer');
select tests.eq(jsonb_array_length(get_plan_timeline((select id from pl)) -> 'suggestions'), 3,
  'the app read includes the suggestions');

-- Privacy -----------------------------------------------------------------------------------------
select tests.login((select zed from u));
select tests.ok(get_plan_timeline((select id from pl)) is null, 'strangers get nothing from the app read');
select tests.eq((select count(*) from plan_stops), 0, 'strangers cannot read stops');
select tests.eq((select count(*) from plan_suggestions), 0, 'strangers cannot read suggestions');
select tests.throws(format('select respond_as_guest(%L, %L, ''X'', ''yes'')', (select share_code from pl), repeat('c', 64)),
  'signed-in users cannot call guest functions', '42501');
select tests.as_anon();
select tests.throws(format('select respond_as_guest(%L, %L, ''X'', ''yes'')', (select share_code from pl), repeat('c', 64)),
  'anon cannot call guest functions directly', '42501');

-- Guests through the edge function's service role -------------------------------------------------
select tests.as_service();
select tests.throws(format($$select suggest_as_guest(%L, %L, 'remove', %L, null, null)$$,
  (select share_code from pl), repeat('c', 64), (select id from plan_stops where position = 3 and plan_id = (select id from pl))),
  'a guest answers before suggesting', '42501');
select respond_as_guest((select share_code from pl), repeat('c', 64), 'Wei Ling', 'yes');
select tests.ok((get_plan_public((select share_code from pl), repeat('c', 64)) ->> 'my_response') = 'yes',
  'a returning guest sees their answer');
select tests.eq(jsonb_array_length(get_plan_public((select share_code from pl)) -> 'stops'), 3,
  'the web page sees the timeline');
select tests.ok(position((select aisha from u)::text in get_plan_public((select share_code from pl))::text) = 0,
  'the web page contains no user ids');
select tests.ok(suggest_as_guest((select share_code from pl), repeat('c', 64), 'edit',
  (select id from plan_stops where position = 3 and plan_id = (select id from pl)),
  jsonb_build_object('note', 'Meet at the main entrance'), null) = 'open',
  'a guest can suggest a change');
select tests.ok(vote_suggestion_as_guest((select share_code from pl), repeat('c', 64),
  (select id from plan_suggestions where kind = 'edit' and status = 'open'), true) = 'open',
  'voting twice keeps one vote');
select tests.throws(format('select vote_suggestion_as_guest(%L, %L, %L, true)', 'Wrong000', repeat('c', 64),
  (select id from plan_suggestions where kind = 'edit' and status = 'open')),
  'a guest can only vote on suggestions in their plan', 'P0002');

-- Confirm closes changes --------------------------------------------------------------------------
select tests.login((select ben from u));
select tests.throws(format('select confirm_plan(%L)', (select id from pl)),
  'only the organiser confirms', '42501');
select tests.login((select aisha from u));
select confirm_plan((select id from pl));
select tests.eq((select count(*) from plans where id = (select id from pl) and status = 'locked'), 1,
  'a confirmed plan needs no single winning place');
select tests.eq((select count(*) from plan_suggestions where plan_id = (select id from pl) and status = 'open'), 0,
  'confirming closes open suggestions');
select tests.throws(format($$select suggest_plan_change(%L, 'remove', %L, null, null)$$,
  (select share_code from pl), (select id from plan_stops where position = 3 and plan_id = (select id from pl))),
  'no changes after confirming', '22023');
select respond_to_plan((select share_code from pl), 'yes');
select tests.ok(true, 'people can still answer after confirming');
select tests.ok(jsonb_array_length(export_my_data() -> 'plan_answers') = 1, 'export includes my answers');

rollback;

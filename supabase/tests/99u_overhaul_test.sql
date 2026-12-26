-- Master overhaul (migrations 20261224000001-02, ADR-054).
begin;

-- Text comparison helper for this file (rolled back with the test).
create function tests.eq(actual text, expected text, msg text) returns void language plpgsql as $$
begin
  perform tests.ok(actual is not distinct from expected, msg || ' (got ' || coalesce(actual, 'null') || ')');
end $$;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('ov_aisha') as aisha,
  tests.make_user('ov_ben') as ben,
  tests.make_user('ov_chloe') as chloe;
grant select on u to authenticated, anon;
insert into friendships values ((select aisha from u), (select ben from u), 'accepted');

-- Places with a made-up word in their names, so the feed tests see only these.
insert into places (name, slug, category, description, address, area, lat, lng, price_band, kind, photo_path)
values
  ('Zqx park one', 'zqx-park-one', 'outdoor', 'A park.', '1 Zqx Road', 'Bedok', 1.33, 103.93, 0, 'park', 'a.jpg'),
  ('Zqx hawker', 'zqx-hawker', 'hawker', 'Food.', '2 Zqx Road', 'Bedok', 1.331, 103.931, 1, 'hawker', null),
  ('Zqx cafe', 'zqx-cafe', 'cafe', 'Coffee.', '3 Zqx Road', 'Bedok', 1.332, 103.932, 2, 'cafe', 'c.jpg');
update places set adults_only = true where slug = 'zqx-cafe';
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status,
                           starts_at, ends_at, price_type, price_max, lat, lng)
values
  ('zqx-soon', 'Zqx concert', 'event', 'music_performance', 'A small music night for testing.', 'Org', 'admin', 'published',
   now() + interval '3 days', now() + interval '3 days 2 hours', 'paid', 8, 1.333, 103.933),
  ('zqx-running', 'Zqx fair', 'event', 'community', 'A weekend fair for testing purposes.', 'Org', 'admin', 'published',
   now() - interval '5 days', now() + interval '10 days', 'free', null, 1.334, 103.934),
  ('zqx-over', 'Zqx old show', 'event', 'music_performance', 'An old show that has already ended.', 'Org', 'admin', 'published',
   now() - interval '9 days', now() - interval '8 days', 'free', null, null, null),
  ('zqx-tbc', 'Zqx someday', 'event', 'community', 'An event with no date announced yet.', 'Org', 'admin', 'published',
   null, null, null, null, null, null);

-- Foundations ----------------------------------------------------------------------------------
select tests.eq((select cost_band from places where slug = 'zqx-hawker'), 'under_10'::text, 'place cost band from price band');
select tests.eq((select weather from places where slug = 'zqx-hawker'), null::text,
  'places added after the backfill keep a null weather until tagged');
select tests.eq((select cost_band from opportunities where slug = 'zqx-soon'), 'under_10'::text, 'listing cost band from price');
select tests.eq((select cost_band from opportunities where slug = 'zqx-tbc'), null::text, 'unknown price stays null');
select tests.ok((select starts_on from opportunities where slug = 'zqx-running')
  = ((now() - interval '5 days') at time zone 'Asia/Singapore')::date, 'starts_on is the Singapore date');
select tests.ok((select count(*) from community_events where is_sample) = 3, 'three sample community events, marked');
select tests.ok(not exists (select 1 from community_events where not is_sample and title like 'SAMPLE%'),
  'no unmarked sample rows');

-- Explore feed ---------------------------------------------------------------------------------
select tests.as_anon();
create temp table f on commit drop as select explore_feed('all', '{}', null, null, 'zqx') as j;
select tests.eq((select (j->>'total')::int from f), 5, 'ended events and (signed out) adults-only places are left out');
select tests.eq((select string_agg(x->>'id', ',' order by n) from f,
                 jsonb_array_elements(j->'items') with ordinality as t(x, n)),
  (select string_agg(id::text, ',' order by n) from (values
     ((select id from opportunities where slug = 'zqx-running'), 1),
     ((select id from places where slug = 'zqx-park-one'), 2),
     ((select id from opportunities where slug = 'zqx-soon'), 3),
     ((select id from places where slug = 'zqx-hawker'), 4),
     ((select id from opportunities where slug = 'zqx-tbc'), 5)) v(id, n)),
  'running event first, one place after each event, then places, then undated');
select tests.eq((select j->'items'->4->>'section' from f), 'tbc'::text, 'undated events are in the tbc section');
select tests.eq((select (explore_feed('place', '{}', null, null, 'zqx')->>'total')::int), 2, 'places only');
select tests.eq((select (explore_feed('event', '{}', null, null, 'zqx')->>'total')::int), 3, 'events only');
select tests.eq((select (explore_feed('all', '{outdoors,food}', null, null, 'zqx')->>'total')::int), 2,
  'topics are ORed (park and hawker)');
select tests.eq((select (explore_feed('all', '{outdoors}', null, 'free', 'zqx')->>'total')::int), 1,
  'filters are ANDed');
select tests.eq((select (explore_feed('all', '{}', null, 'under_10', 'zqx')->>'total')::int), 4,
  'under $10 includes free and leaves out unknown prices');
select tests.eq((select (explore_feed('all', '{}', 'outdoor', null, 'zqx')->>'total')::int), 0,
  'a weather filter hides items whose weather is unknown');
select tests.eq((select explore_feed('all', '{outdoors}', null, null, 'zqx')->'counts'->>'food'), '1'::text,
  'tile counts ignore the selected topics');
select tests.eq((select (explore_feed('all', '{}', null, null, 'zqx', false, false, 2, 2)->'items'->0->>'id')),
  (select id::text from opportunities where slug = 'zqx-soon'), 'paging with offset and limit');
select tests.throws($$select explore_feed('all', '{}', 'rainy', null, '')$$, 'unknown weather refused', '22023');

-- Planner retrieval ----------------------------------------------------------------------------
select tests.login((select aisha from u));
select tests.ok(not exists (select 1 from plan_candidates(1.33, 103.93, 2, current_date, null, null)
                            where name = 'Zqx cafe'), 'the planner never suggests adults-only places');
select tests.ok(exists (select 1 from plan_candidates(1.33, 103.93, 2, (now() at time zone 'Asia/Singapore')::date, null, null)
                        where name = 'Zqx fair'), 'events running on the date are candidates');
select tests.ok(not exists (select 1 from plan_candidates(1.33, 103.93, 2, (now() at time zone 'Asia/Singapore')::date, null, null)
                            where name = 'Zqx concert'), 'events on other dates are not');
select tests.ok(not exists (select 1 from plan_candidates(1.33, 103.93, 2, null, null, array['free'])
                            where name = 'Zqx hawker'), 'budget is a hard constraint');

-- Planner limits -------------------------------------------------------------------------------
select record_plan_generation('full', repeat('a', 64), 'ranker') from generate_series(1, 200);
select tests.throws($$select record_plan_generation('full', repeat('b', 64), 'ranker')$$,
  'plan 201 in a day refused', 'P0001');
select tests.eq((plan_generation_allowance()->>'today_used')::int, 200, 'allowance shows usage');
select tests.ok(cached_plan_generation(repeat('a', 64)) is null, 'nothing cached without a result');

-- Plans: visibility, editing, versions -----------------------------------------------------------
select tests.as_owner();
insert into plans (id, creator_id, title, share_code, visibility)
values ('00000000-0000-0000-0000-0000000000a1', (select aisha from u), 'Friends plan', 'OvFr1234', 'friends'),
       ('00000000-0000-0000-0000-0000000000a2', (select aisha from u), 'Private plan', 'OvPr1234', 'private');
insert into plan_stops (plan_id, position, name)
values ('00000000-0000-0000-0000-0000000000a1', 0, 'Somewhere');

select tests.login((select ben from u));
select tests.eq((select count(*) from plans where id = '00000000-0000-0000-0000-0000000000a1'), 1::bigint,
  'a friend reads a plan shared with friends');
select tests.eq((select count(*) from plan_stops where plan_id = '00000000-0000-0000-0000-0000000000a1'), 1::bigint,
  'and its stops');
select tests.eq((select count(*) from plans where id = '00000000-0000-0000-0000-0000000000a2'), 0::bigint,
  'a friend cannot read a private plan');
select tests.eq((select count(*) from friends_plans()), 1::bigint, 'friends_plans lists the shared plan');
select tests.throws($$select save_plan_itinerary('00000000-0000-0000-0000-0000000000a1', 1, '[]')$$,
  'a friend who is not in the plan cannot edit it', '42501');

select tests.login((select chloe from u));
select tests.eq((select count(*) from plans where id = '00000000-0000-0000-0000-0000000000a1'), 0::bigint,
  'a non-friend cannot read a friends plan');
select tests.eq((select count(*) from plan_stops where plan_id = '00000000-0000-0000-0000-0000000000a1'), 0::bigint,
  'nor its stops');
select tests.eq((select count(*) from friends_plans()), 0::bigint, 'friends_plans is empty for a non-friend');

select tests.login((select aisha from u));
create temp table v (n int) on commit drop;
grant all on v to authenticated;
insert into v select version from plans where id = '00000000-0000-0000-0000-0000000000a1';
select tests.throws(format($$select save_plan_itinerary('00000000-0000-0000-0000-0000000000a1', %s,
  jsonb_build_array(jsonb_build_object('name', 'Made up', 'place_id', gen_random_uuid())))$$, (select n from v)),
  'a made-up venue id is refused', '22023');
select tests.ok(save_plan_itinerary('00000000-0000-0000-0000-0000000000a1', (select n from v),
  jsonb_build_array(jsonb_build_object('name', 'ignored', 'place_id', (select id from places where slug = 'zqx-park-one'),
                                       'duration_minutes', 60)),
  '{"title": "AI original"}') > (select n from v), 'saving returns a newer version');
select tests.eq((select name from plan_stops where plan_id = '00000000-0000-0000-0000-0000000000a1'), 'Zqx park one',
  'the catalogue name wins over the name the client sent');
select tests.throws(format($$select save_plan_itinerary('00000000-0000-0000-0000-0000000000a1', %s, '[]')$$, (select n from v)),
  'saving from an old version is refused as a conflict', '40001');
select tests.eq((select original_snapshot->>'title' from plans where id = '00000000-0000-0000-0000-0000000000a1'),
  'AI original', 'the original snapshot is kept');

-- Roles: the creator decides who edits --------------------------------------------------------
select tests.as_owner();
insert into plan_voters (plan_id, user_id, display_name)
values ('00000000-0000-0000-0000-0000000000a1', (select ben from u), 'Ben');
select tests.login((select ben from u));
select tests.ok(not can_edit_plan('00000000-0000-0000-0000-0000000000a1'), 'a participant cannot edit by default');
select tests.throws(format($$select set_plan_role('00000000-0000-0000-0000-0000000000a1', '%s', 'collaborator')$$,
  (select ben from u)), 'a participant cannot give themselves a role', '42501');
select tests.login((select aisha from u));
select tests.throws(format($$select set_plan_role('00000000-0000-0000-0000-0000000000a1', '%s', 'creator')$$,
  (select ben from u)), 'nobody can be made a second creator', '22023');
select tests.throws(format($$select set_plan_role('00000000-0000-0000-0000-0000000000a1', '%s', 'collaborator')$$,
  (select chloe from u)), 'someone who has not answered the plan gets no role (and is told so)', 'P0002');
select set_plan_role('00000000-0000-0000-0000-0000000000a1', (select ben from u), 'collaborator');
select tests.login((select ben from u));
select tests.ok(can_edit_plan('00000000-0000-0000-0000-0000000000a1'), 'a collaborator can edit');
select tests.login((select aisha from u));
select set_plan_role('00000000-0000-0000-0000-0000000000a1', (select ben from u), 'viewer');
update plans set participants_can_edit = true where id = '00000000-0000-0000-0000-0000000000a1';
select tests.login((select ben from u));
select tests.ok(not can_edit_plan('00000000-0000-0000-0000-0000000000a1'),
  'a viewer cannot edit even when participants may');
select tests.eq((select count(*) from plans where id = '00000000-0000-0000-0000-0000000000a1'
  and participants_can_edit), 1::bigint, 'the creator''s setting is stored');
update plans set participants_can_edit = false where id = '00000000-0000-0000-0000-0000000000a1';
select tests.eq((select count(*) from plans where id = '00000000-0000-0000-0000-0000000000a1'
  and participants_can_edit), 1::bigint, 'nobody but the creator can change who may edit');
select tests.login((select aisha from u));

-- Avatars ---------------------------------------------------------------------------------------
select tests.throws(format($$update profiles set avatar_url = 'avatars/%s/me.jpg' where id = auth.uid()$$, (select ben from u)),
  'a profile cannot point at another person''s avatar folder', '23514');
update profiles set avatar_url = 'avatars/' || auth.uid() || '/me.jpg' where id = auth.uid();
select tests.eq((select avatar_url from profiles where id = auth.uid()), 'avatars/' || (select aisha from u) || '/me.jpg',
  'your own avatar path is accepted');
select tests.throws($$update profiles set avatar_url = 'https://example.com/track.gif' where id = auth.uid()$$,
  'a profile cannot point at an outside image address', '23514');

-- Friend requests (existing table, decision D2) ---------------------------------------------------
select tests.login((select chloe from u));
insert into friendships values ((select chloe from u), (select aisha from u), 'pending');
select tests.throws(format($$insert into friendships values (%L, %L, 'pending')$$, (select chloe from u), (select aisha from u)),
  'a duplicate friend request fails', '23505');
select tests.throws(format($$insert into friendships values (%L, %L, 'pending')$$, (select chloe from u), (select chloe from u)),
  'a self request fails');
select tests.throws(format($$insert into friendships values (%L, %L, 'accepted')$$, (select chloe from u), (select ben from u)),
  'nobody can make themselves someone''s friend without acceptance');

rollback;

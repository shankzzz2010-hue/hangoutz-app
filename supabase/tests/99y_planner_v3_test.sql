-- Planner v3 (migration 20261227000001): spending guard, private costs, own feedback, opt-in areas,
-- and friend reasons that respect hidden hearts, private profiles and blocks.
begin;
select tests.as_owner();
select tests.activate_samples(3);
create temp table u on commit drop as select
  tests.make_user('v3_ann') as ann, tests.make_user('v3_bob') as bob, tests.make_user('v3_cat') as cat,
  tests.make_user('v3_dee') as dee, tests.make_user('v3_eve', 'private') as eve, tests.make_user('v3_fay') as fay;
grant select on u to authenticated, anon, service_role;
insert into friendships values
  ((select ann from u), (select bob from u), 'accepted'), ((select ann from u), (select cat from u), 'accepted'),
  ((select ann from u), (select dee from u), 'accepted'), ((select ann from u), (select eve from u), 'accepted'),
  ((select ann from u), (select fay from u), 'blocked');
update profiles set interests = '{board_games}' where id in (select bob from u union select cat from u union select eve from u union select fay from u);
update profiles set interests = '{board_games,desserts}', hearts_in_recommendations = false where id = (select dee from u);
update places set kind = 'park' where id = tests.place(1);
insert into hearts (user_id, place_id) values ((select bob from u), tests.place(1)), ((select dee from u), tests.place(1)),
  ((select eve from u), tests.place(1)), ((select fay from u), tests.place(1));

-- Spending guard and private costs
select tests.login((select ann from u));
select tests.throws($$select provider_usage_hit('overpass', '2026-12-24', 1, 10)$$, 'users cannot spend an allowance', '42501');
select tests.throws($$select * from provider_usage$$, 'users cannot read usage', '42501');
select tests.throws($$select * from planner_run_costs$$, 'users cannot read costs', '42501');
select tests.as_service();
select tests.ok(provider_usage_hit('workers_ai', '2026-12-24', 6, 10), 'six of ten units');
select tests.ok(not provider_usage_hit('workers_ai', '2026-12-24', 5, 10), 'a call that would pass the limit is refused');
select tests.ok(provider_usage_hit('workers_ai', '2026-12-24', 4, 10), 'and it took nothing, so four more still fit');
select tests.ok(provider_usage_hit('workers_ai', '2026-12-25', 10, 10), 'a new day starts again');

-- Feedback: own rows only
select tests.login((select bob from u));
insert into planner_feedback (action, tags) values ('swapped', '{korean}');
select tests.login((select ann from u));
select tests.eq((select count(*) from planner_feedback), 0, 'nobody reads another person''s planner activity');
select tests.throws(format('insert into planner_feedback (user_id, action, tags) values (%L, ''kept'', ''{thai}'')', (select bob from u)),
  'or writes it for them', '42501');

-- Interests: two or more visible friends, never a blocked, private or opted-out one
select tests.eq((select friends from planner_friend_interests() where interest = 'board_games'), 2, 'bob and cat; not dee (opted out), eve (private) or fay (blocked)');
select tests.eq((select out_of from planner_friend_interests() where interest = 'board_games'), 2, 'out of the friends who may be counted');
select tests.eq((select count(*) from planner_friend_interests() where interest = 'desserts'), 0, 'one person''s interest is never shown');
select tests.eq((select count(*) from planner_friend_tastes('{park}')), 1, 'only bob''s heart is named');
select tests.ok((select friend_id from planner_friend_tastes('{park}')) = (select bob from u), 'and it is bob');

-- Meeting areas: opt-in, unnamed, and only when nobody can be singled out
select tests.as_owner();
insert into groups (owner_id, name) values ((select ann from u), 'V3 crew');
create temp table g on commit drop as select id from groups where name = 'V3 crew';
grant select on g to authenticated, anon;
insert into group_members select (select id from g), x from (select ann from u union select bob from u union select cat from u) s(x) on conflict do nothing;
insert into meeting_areas (user_id, area) values ((select ann from u), (select min(name) from planning_areas)), ((select bob from u), (select max(name) from planning_areas));
select tests.login((select ann from u));
select tests.eq((select count(*) from meeting_areas), 1, 'you only read your own area');
select tests.eq((select count(*) from planner_group_areas((select id from g))), 0, 'one other person''s area is not shown');
select tests.as_owner();
insert into meeting_areas (user_id, area) values ((select cat from u), (select max(name) from planning_areas));
select tests.login((select ann from u));
select tests.eq((select sum(people) from planner_group_areas((select id from g)))::int, 3, 'with two others in, areas appear without names');
select tests.login((select dee from u));
select tests.eq((select count(*) from planner_group_areas((select id from g))), 0, 'someone outside the group sees nothing');
select tests.login((select ann from u));
select tests.ok((select export_my_data() ? 'planner_choices' and export_my_data() ? 'meeting_area'), 'your data download covers the planner');
select tests.throws($$select * from open_places limit 1$$, 'the open places table is read by the server only', '42501');
select tests.throws($$select * from search_open_places(1.3,103.8,500)$$, 'and so is its search', '42501');
select tests.as_owner();
insert into open_places (id, name, category, kinds, search, address, postal_code, lat, lng, confidence, dataset, release) values
  ('test-near-0001', 'Near', 'restaurant', '{korean_restaurant}', 'near korean restaurant', null, null, 1.3, 103.85, 0.95, 'x', 'x'),
  ('test-mall-0001', 'In mall', 'restaurant', '{korean_restaurant}', 'in mall korean restaurant', 'Singapore 608549', '608549', 1.301, 103.85, 0.95, 'x', 'x'),
  ('test-thai-0001', 'Other', 'restaurant', '{thai_restaurant}', 'other thai restaurant', null, null, 1.3, 103.85, 0.95, 'x', 'x');
select tests.ok((select string_agg(name, ',') = 'In mall,Near' from search_open_places(1.3, 103.85, 500, null, '{korean_restaurant}', null, '{608549}')), 'the building asked for comes first, and only that kind');
select tests.as_anon();
select tests.throws($$select * from planner_friend_interests()$$, 'signed-out callers get nothing', '42501');
select tests.throws($$select * from planner_friend_tastes('{park}')$$, 'signed-out callers get no hearts', '42501');
rollback;

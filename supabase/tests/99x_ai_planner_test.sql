-- AI planner v1 (migration 20261225000001): mall directory, quota guard, run limits, stop sources,
-- external hearts and friends' hearts for reasons.
begin;

select tests.as_owner();
select tests.activate_samples(3);
create temp table u on commit drop as select
  tests.make_user('pl_ann') as ann,
  tests.make_user('pl_bob') as bob,
  tests.make_user('pl_cat') as cat,
  tests.make_user('pl_dee') as dee,
  tests.make_user('pl_eve', 'private') as eve;
grant select on u to authenticated, anon, service_role;
insert into friendships values ((select ann from u), (select bob from u), 'accepted');
insert into friendships values ((select ann from u), (select dee from u), 'accepted');
insert into friendships values ((select ann from u), (select eve from u), 'accepted');
update profiles set hearts_in_recommendations = false where id = (select dee from u);
insert into hearts (user_id, place_id) values ((select bob from u), tests.place(1)),
  ((select dee from u), tests.place(1)), ((select eve from u), tests.place(1)),
  ((select cat from u), tests.place(1));

-- Mall directory: seeded from OneMap, public read, no API writes ---------------------------------------
select tests.ok((select count(*) from mall_directory) >= 27, 'at least Jem, Westgate and 25 more malls are seeded');
select tests.ok((select street_address from mall_directory where id = 'jem') = '50 Jurong Gateway Road', 'Jem has its street address');
select tests.ok(exists (select 1 from mall_tenants where mall_id = 'jem' and name = 'Shaw Theatres Jem' and category = 'cinema'),
  'Jem''s cinema is a tenant, from OneMap');
select tests.as_anon();
select tests.ok((select count(*) from mall_directory where id = 'westgate') = 1, 'signed-out visitors can read the directory');
select tests.throws($$insert into mall_directory (id, name, street_address, postal_code, lat, lng, source, fetched_at)
  values ('fake', 'Fake', '1 Fake Road', '123456', 1.3, 103.8, 'admin', now())$$, 'the API cannot add malls', '42501');
select tests.login((select ann from u));
select tests.throws($$update mall_tenants set cuisine_tags = '{korean}'$$, 'the API cannot change tenants', '42501');

-- Quota guard -------------------------------------------------------------------------------------------
select tests.throws($$select * from api_usage$$, 'signed-in users cannot read api_usage', '42501');
select tests.throws($$select api_usage_hit('google_places', 'text_search_pro', '2026-12', 4000)$$,
  'signed-in users cannot spend the quota', '42501');
select tests.as_service();
select tests.ok(api_usage_hit('google_places', 'text_search_pro', '2026-12', 2), 'first call under the guard');
select tests.ok(api_usage_hit('google_places', 'text_search_pro', '2026-12', 2), 'second call under the guard');
select tests.ok(not api_usage_hit('google_places', 'text_search_pro', '2026-12', 2), 'the guard stops at the limit');
select tests.eq((select count from api_usage where sku = 'text_search_pro'), 2, 'a refused call is not counted');
select tests.ok(api_usage_hit('google_places', 'text_search_pro', '2027-01', 2), 'a new month starts again');
select tests.as_anon();
select tests.throws($$select * from planner_cache$$, 'the cache is not readable from the API', '42501');

-- Run limits: 10 generations a day, 3 model edits per plan a day -----------------------------------------
select tests.login((select bob from u));
select record_ai_plan_run('full', repeat('a', 64), 'ranker') from generate_series(1, 200);
select tests.throws($$select record_ai_plan_run('full', repeat('a', 64), 'ranker')$$, 'plan 201 in a day is refused', 'P0001');
select record_ai_plan_run('partial', repeat('b', 64), 'ai') from generate_series(1, 3);
select tests.throws($$select record_ai_plan_run('partial', repeat('b', 64), 'ai')$$, 'a 4th model edit on a plan in a day is refused', 'P0001');
select tests.ok(record_ai_plan_run('partial', repeat('b', 64), 'ranker') is not null, 'non-model edits stay free');
select tests.throws($$select record_ai_plan_run('partial', 'edit:2026-12-27', 'ranker')$$, 'the run log takes only SHA-256 hashes, so functions must hash their keys', '23514');
select tests.eq((select count(*) from planner_runs), 204, 'bob sees his own runs in planner_runs');
select tests.login((select ann from u));
select tests.eq((select count(*) from planner_runs), 0, 'nobody else sees bob''s runs');
select tests.as_anon();
select tests.throws($$select record_ai_plan_run('full', repeat('a', 64), 'ranker')$$, 'signed-out callers cannot run the planner', '42501');

-- Plans stay private: a stranger cannot read another user's plan or its stops ------------------------------
select tests.login((select ann from u));
create temp table pl (id uuid, share_code text) on commit drop;
grant all on pl to authenticated, anon, service_role;
insert into pl select * from create_timeline_plan('AI day', null, null, null, array[]::uuid[],
  jsonb_build_array(
    jsonb_build_object('starts_at', '2027-01-09T04:00:00Z', 'location', jsonb_build_object('name', 'Korean lunch', 'lat', 1.3333, 'lng', 103.7433)),
    jsonb_build_object('starts_at', '2027-01-09T05:00:00Z', 'location', jsonb_build_object('name', 'Avengers: Doomsday', 'lat', 1.3334, 'lng', 103.7433))),
  'creator');
select tests.eq(set_plan_stop_sources((select id from pl), jsonb_build_array(
  jsonb_build_object('provider', 'google_places', 'provider_place_id', 'ChIJabcdefghij123', 'stop_kind', 'meal',
    'provenance', jsonb_build_object('venue', jsonb_build_object('source', 'google_places', 'status', 'verified'))),
  jsonb_build_object('provider', 'mall_directory', 'provider_place_id', 'jem:Shaw Theatres Jem', 'stop_kind', 'movie'))), 2,
  'the planner records each stop''s source');
select tests.ok((select provider_place_id from plan_stops where plan_id = (select id from pl) order by position limit 1) = 'ChIJabcdefghij123',
  'a Google stop keeps only its place id');
select tests.login((select cat from u));
select tests.eq((select count(*) from plans where id = (select id from pl)), 0, 'a stranger cannot read the plan');
select tests.eq((select count(*) from plan_stops where plan_id = (select id from pl)), 0, 'a stranger cannot read its stops');
select tests.throws(format('select set_plan_stop_sources(%L, %L)', (select id from pl), '[]'), 'a stranger cannot edit the stops', '42501');
select tests.login((select bob from u));
select tests.eq((select count(*) from plans where id = (select id from pl)), 0, 'even a friend cannot read a private plan they are not in');

-- External hearts: only the place id, owner writes, friends read under the usual rules -------------------
select tests.login((select bob from u));
insert into external_hearts (user_id, provider, provider_place_id) values ((select bob from u), 'google_places', 'ChIJabcdefghij123');
select tests.throws(format($$insert into external_hearts (user_id, provider, provider_place_id) values (%L, 'google_places', 'ChIJabcdefghij999')$$, (select ann from u)),
  'you cannot heart for someone else', '42501');
select tests.login((select cat from u));
select tests.eq((select count(*) from external_hearts), 0, 'a stranger cannot see bob''s hearts');
select tests.login((select ann from u));
select tests.eq((select count(*) from external_hearts), 1, 'a friend can');

-- Friends' hearts for reasons ------------------------------------------------------------------------------
select tests.login((select ann from u));
create temp table fh on commit drop as select * from planner_friend_hearts(array[tests.place(1)], array['ChIJabcdefghij123']);
grant select on fh to authenticated;
select tests.eq((select count(*) from fh where friend_id = (select bob from u) and friend_name is not null), 2, 'bob is named on both places he hearted');
select tests.eq((select count(*) from fh where friend_id is null and friend_name is null), 1,
  'dee hid their hearts from recommendations: counted, never named');
select tests.eq((select count(*) from fh), 3, 'three visible hearts in all: bob twice, dee once');
select tests.eq((select count(*) from fh where friend_id in ((select eve from u), (select cat from u))), 0,
  'a private friend and a stranger never appear');
select tests.as_anon();
select tests.throws($$select * from planner_friend_hearts(null, null)$$, 'signed-out callers get nothing', '42501');

rollback;

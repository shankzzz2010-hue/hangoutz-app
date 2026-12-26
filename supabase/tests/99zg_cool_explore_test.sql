-- ADR-071: open venues sorted into niches, readable by anyone, kept as a place on first use.
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
create temp table u on commit drop as select n, tests.make_user('ce_' || n) as id from generate_series(1, 2) n;
grant select on u to authenticated, anon;
create function pg_temp.uid(k int) returns uuid language sql as 'select id from u where n = k';
insert into open_places (id, name, category, kinds, search, address, lat, lng, website, confidence, dataset, release) values
  ('00000000-0000-4000-8000-0000000000a1', 'TEST CrossFit & Hyrox', 'activity', '{gym}', 'test crossfit hyrox gym', '1 Test Road', 1.30, 103.85, 'http://test.example', 0.95, 'test', 't'),
  ('00000000-0000-4000-8000-0000000000a2', 'TEST Noodles', 'restaurant', '{restaurant}', 'test noodles restaurant', null, 1.30, 103.85, null, 0.95, 'test', 't'),
  ('00000000-0000-4000-8000-0000000000a3', 'TEST Boulder Cafe', 'cafe', '{cafe}', 'test boulder cafe', null, 1.30, 103.85, null, 0.95, 'test', 't'),
  ('00000000-0000-4000-8000-0000000000a4', 'TEST Climbing Pte Ltd', 'activity', '{rock_climbing_spot}', 'x', null, 1.30, 103.85, null, 0.95, 'test', 't');
select tests.ok((select niche from open_places where name = 'TEST CrossFit & Hyrox') = 'crossfit', 'a name proves a niche');
select tests.ok((select count(*) from open_places where name like 'TEST%' and niche is null) = 3, 'a noodle shop, a cafe called Boulder and a company are in none');

set local role anon;
select tests.ok((select count(*) from open_places where name like 'TEST%') = 4, 'anyone can read open data');
select tests.throws('update open_places set name = ''x''', 'nobody can change it', '42501');
select tests.throws('select keep_open_place(''00000000-0000-4000-8000-0000000000a1'')', 'nor make places by hand', '42501');
reset role;

select tests.login(pg_temp.uid(1));
insert into hearts (user_id, place_id) values (pg_temp.uid(1), '00000000-0000-4000-8000-0000000000a1');
select tests.ok((select name = 'TEST CrossFit & Hyrox' and source = 'overture' and niche = 'crossfit' and not price_known
  and website is null and status = 'active' and address = '1 Test Road' from places where id = '00000000-0000-4000-8000-0000000000a1'), 'a heart keeps the venue as a place, price unknown');
insert into visits (user_id, place_id) values (pg_temp.uid(1), '00000000-0000-4000-8000-0000000000a2');
select tests.ok((select rate_place(4, 'Good', 'friends', '00000000-0000-4000-8000-0000000000a2') is not null), 'and it can be rated after a visit');
select tests.login(pg_temp.uid(2));
insert into hearts (user_id, place_id) values (pg_temp.uid(2), '00000000-0000-4000-8000-0000000000a1');
select tests.ok((select count(*) from places where name = 'TEST CrossFit & Hyrox') = 1, 'the second heart makes no second place');
select tests.throws('insert into hearts (user_id, place_id) values (auth.uid(), gen_random_uuid())', 'an unknown id is still refused', '23503');
rollback;

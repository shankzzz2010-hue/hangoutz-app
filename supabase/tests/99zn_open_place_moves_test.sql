-- Corrected pins (ADR-095).
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
create temp table o on commit drop as select gen_random_uuid() as id;
grant select on o to authenticated, anon;
insert into open_places (id, name, category, kinds, search, address, lat, lng, confidence, dataset, release)
  select id::text, 'TEST Jump', 'activity', '{x}', 'test jump', '46 Kim Yam Rd', 1.2929, 103.8388, 0.8, 'meta', 'r1' from o;
select tests.ok(not has_table_privilege('anon', 'public.open_place_moves', 'select') and not has_table_privilege('authenticated', 'public.open_place_moves', 'select'), 'corrections are the server''s');
select tests.login(tests.make_user('mv_1'));
select tests.throws($$select move_open_place('x', 1, 1, 1, 1, 'checked')$$, 'nobody moves a place through the API', '42501');
select tests.as_owner();
select keep_open_place((select id from o));
select tests.ok(not move_open_place((select id::text from o), 1.3, 103.8, 1.31, 103.81, 'onemap'), 'evidence about another pin changes nothing');
select tests.ok(move_open_place((select id::text from o), 1.2929, 103.8388, 1.3039, 103.9044, 'checked', null, '50 East Coast Road', '428769'), 'a correction is made');
select tests.ok((select lat = 1.3039 and address = '50 East Coast Road' from places where id = (select id from o)), 'the copy people hearted moves too');
select tests.eq((select count(*) from open_place_moves where was_lat = 1.2929 and was_address = '46 Kim Yam Rd'), 1, 'and the old pin is kept');
update open_places set lat = 1.2929, lng = 103.8388, address = '46 Kim Yam Rd', release = 'r2' where id = (select id::text from o);
select tests.ok((select lat = 1.3039 and address = '50 East Coast Road' from open_places where id = (select id::text from o)), 'the next release repeating the mistake does not bring it back');
update open_places set lat = 1.2931, lng = 103.8390, address = '46 kim yam rd', release = 'r2b' where id = (select id::text from o);
select tests.ok((select lat = 1.3039 from open_places where id = (select id::text from o)), 'nor does the old address with a slightly different pin');
update open_places set lat = 1.35, lng = 103.95, address = '1 New Road', release = 'r3' where id = (select id::text from o);
select tests.ok((select lat = 1.35 from open_places where id = (select id::text from o)), 'a release that says something new wins');
rollback;

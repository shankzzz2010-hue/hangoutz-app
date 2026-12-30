-- Places that have closed, or may have (ADR-096).
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
create temp table u on commit drop as select tests.make_user('cl_' || n) as id, n from generate_series(1, 2) n;
create temp table o on commit drop as select gen_random_uuid() as id;
grant select on u, o to authenticated, anon;
insert into open_places (id, name, category, kinds, search, address, lat, lng, confidence, dataset, release)
  select id::text, 'TEST Gone Kopi', 'cafe', '{cafe}', 'test gone kopi cafe', '1 Test Road', 1.4, 103.6, 0.9, 'Overture', 't' from o;
select tests.login((select id from u where n = 1));
insert into reports (place_id, reporter_id, reason) values ((select id from o), auth.uid(), 'closed');
insert into reports (place_id, reporter_id, reason) values ((select id from o), auth.uid(), 'moved');
select tests.ok((select closed is null from open_places where id = (select id::text from o)), 'one person, however often, changes nothing');
select tests.throws($$update open_places set closed = 'closed' where id = (select id::text from o)$$, 'nobody closes a place through the API', '42501');
select tests.login((select id from u where n = 2));
insert into reports (place_id, reporter_id, reason) values ((select id from o), auth.uid(), 'closed');
select tests.ok((select closed = 'maybe' and closed_why = 'reports' from open_places where id = (select id::text from o)), 'two people: it may have closed');
select tests.as_owner();
select tests.eq((select count(*) from search_open_places(1.4, 103.6, 100, array['cafe']) where name = 'TEST Gone Kopi'), 0, 'the planner does not offer it unasked');
select tests.eq((select count(*) from search_open_places(1.4, 103.6, 100, null, null, array['gone', 'kopi']) where name = 'TEST Gone Kopi'), 1, 'but finds it by name');
update reports set resolved = true where place_id = (select id from o);
select tests.ok((select closed is null from open_places where id = (select id::text from o)), 'an admin settling the reports takes it back');
update places set status = 'closed' where id = (select id from o);
select tests.ok((select closed = 'closed' from open_places where id = (select id::text from o)), 'closed by an admin stays closed in the open data');
select tests.eq((select count(*) from search_open_places(1.4, 103.6, 100, null, null, array['gone', 'kopi']) where name = 'TEST Gone Kopi'), 0, 'and is found nowhere');
update places set status = 'active' where id = (select id from o);
select tests.ok((select closed is null from open_places where id = (select id::text from o)), 'and opens again if that was a mistake');
update open_places set closes_on = (now() at time zone 'Asia/Singapore')::date + 1 where id = (select id::text from o);
select tests.eq((select count(*) from search_open_places(1.4, 103.6, 100, null, null, array['gone', 'kopi']) where name = 'TEST Gone Kopi'), 1, 'open until its closing date');
update open_places set closes_on = (now() at time zone 'Asia/Singapore')::date where id = (select id::text from o);
select tests.eq((select count(*) from search_open_places(1.4, 103.6, 100, null, null, array['gone', 'kopi']) where name = 'TEST Gone Kopi'), 0, 'and closed on it');
rollback;

begin;

select tests.as_owner();
select tests.activate_samples(10);
create temp table u on commit drop as select
  tests.make_user('aisha') as aisha,
  tests.make_user('ben') as ben,
  tests.make_user('chloe') as chloe,
  tests.make_user('priv', 'private') as priv,
  tests.make_user('eve') as eve;
grant select on u to authenticated, anon;
insert into friendships values ((select aisha from u), (select ben from u), 'accepted');
insert into friendships values ((select aisha from u), (select priv from u), 'accepted');
insert into admins values ((select eve from u));

-- Places ---------------------------------------------------------------------------------------
select tests.as_anon();
select tests.eq((select count(*) from places), 10, 'anon sees active places only');
select tests.eq((select count(*) from places where status = 'hidden'), 0,
  'hidden SAMPLE places are invisible to the public');
select tests.eq((select count(*) from mrt_stations), 147, 'anon can read MRT stations');
update places set name = 'anon-edit';
select tests.as_owner();
select tests.eq((select count(*) from places where name = 'anon-edit'), 0,
  'anon cannot edit places (update matches no rows)');

select tests.login((select aisha from u));
select tests.throws(
  'insert into places (name, slug, category, description, address, area, lat, lng, price_band) values (''X'', ''x'', ''cafe'', ''desc'', ''addr'', ''Clementi'', 1.3, 103.7, 1)',
  'a normal user cannot add places', '42501');
update places set name = 'Vandalised';
select tests.eq((select count(*) from places where name = 'Vandalised'), 0,
  'a normal user cannot edit places');

select tests.login((select eve from u));
select tests.eq((select count(*) from places), 30, 'admins see hidden places too');
insert into places (name, slug, category, description, address, area, lat, lng, price_band)
  values ('Admin Cafe', 'admin-cafe', 'cafe', 'Our own words.', '1 Test Road', 'Clementi', 1.31, 103.76, 1);
select tests.eq((select count(*) from places where slug = 'admin-cafe'), 1, 'admins can add places');
select tests.throws(
  'insert into places (name, slug, category, description, address, area, lat, lng, price_band) values (''Far'', ''far'', ''cafe'', ''d'', ''a'', ''X'', 40.7, -74.0, 1)',
  'coordinates outside Singapore are rejected', '23514');

-- Hearts --------------------------------------------------------------------------------------
select tests.login((select aisha from u));
insert into hearts (user_id, place_id) values ((select aisha from u), tests.place(1));
insert into visits (user_id, place_id) values ((select aisha from u), tests.place(2));
select tests.throws(
  format('insert into hearts (user_id, place_id) values (%L, %L)', (select ben from u), tests.place(1)),
  'you cannot heart on someone else''s behalf', '42501');

select tests.login((select priv from u));
insert into hearts (user_id, place_id) values ((select priv from u), tests.place(3));

select tests.login((select ben from u));
insert into hearts (user_id, place_id) values ((select ben from u), tests.place(1));
select tests.eq((select count(*) from hearts where user_id = (select aisha from u)), 1,
  'a friend sees your hearts');
select tests.eq((select count(*) from visits where user_id = (select aisha from u)), 1,
  'a friend sees your visits');

select tests.login((select chloe from u));
select tests.eq((select count(*) from hearts where user_id <> (select chloe from u)), 0,
  'a stranger cannot see anyone''s hearts');
select tests.eq((select count(*) from visits), 0, 'a stranger cannot see visits');

select tests.login((select aisha from u));
select tests.eq((select count(*) from hearts where user_id = (select priv from u)), 0,
  'a friend with hearts set to private stays private');
select tests.eq((select count(*) from hearts where place_id = tests.place(1)), 2,
  'overlap: you see your own and your friends'' hearts on a place');

delete from hearts where user_id = (select ben from u);
select tests.as_owner();
select tests.eq((select count(*) from hearts where user_id = (select ben from u)), 1,
  'you cannot delete someone else''s hearts');

select tests.as_anon();
select tests.eq((select count(*) from hearts), 0, 'anon never sees hearts');

-- Visibility toggles immediately.
select tests.login((select ben from u));
update profiles set hearts_visibility = 'private' where id = (select ben from u);
select tests.login((select aisha from u));
select tests.eq((select count(*) from hearts where user_id = (select ben from u)), 0,
  'switching to private hides your hearts from friends right away');

-- Reports -------------------------------------------------------------------------------------
select tests.login((select chloe from u));
insert into reports (place_id, reporter_id, reason, note)
  values (tests.place(1), (select chloe from u), 'closed', 'Shutters down for weeks');
select tests.eq((select count(*) from reports), 0, 'reporters cannot read the reports queue');
select tests.throws(
  format('insert into reports (place_id, reporter_id, reason) values (%L, %L, ''closed'')', tests.place(1), (select ben from u)),
  'you cannot report as someone else', '42501');

select tests.login((select eve from u));
select tests.eq((select count(*) from reports), 1, 'admins see the reports queue');
update reports set resolved = true;
select tests.eq((select count(*) from reports where resolved), 1, 'admins can resolve reports');

rollback;

-- A photo on an open-data place (ADR-093).
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
create temp table u on commit drop as select tests.make_user('op_1') as id;
create temp table o on commit drop as select gen_random_uuid() as id;
grant select on u, o to authenticated, anon;
insert into open_places (id, name, category, kinds, search, address, lat, lng, confidence, dataset, release)
  select id::text, 'TEST Corner Kopi', 'cafe', '{cafe}', 'test corner kopi cafe', '1 Test Road', 1.31, 103.85, 0.9, 'Overture', 't' from o;
select tests.as_anon();
select tests.throws($$select add_place_photo((select id from o), 'community/' || gen_random_uuid() || '.jpg')$$, 'you sign in first', '42501');
select tests.login((select id from u));
select tests.throws($$select add_place_photo((select id from o), '../x.jpg')$$, 'only an uploaded file', '22023');
select tests.as_owner();
select tests.eq((select count(*) from places where id = (select id from o)), 0, 'a refused photo adds nothing to our list');
select tests.login((select id from u));
select add_place_photo((select id from o), 'community/' || gen_random_uuid() || '.jpg');
select tests.eq((select count(*) from place_images where place_id = (select id from o)), 1, 'the first photo goes up');
select tests.ok((select source = 'overture' and photo_path like 'community/%' from places where id = (select id from o)), 'the place is kept under the same id, still marked as open data, with its photo');
select tests.throws($$select add_place_photo(gen_random_uuid(), 'community/' || gen_random_uuid() || '.jpg')$$, 'a place nobody holds is refused', 'P0002');
rollback;

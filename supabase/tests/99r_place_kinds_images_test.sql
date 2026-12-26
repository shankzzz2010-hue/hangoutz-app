-- Structured place kinds, place images and the website column (migration 20261223000003).
begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('pk_amy') as amy,
  tests.make_user('pk_bob') as bob;
grant select on u to authenticated, anon;
insert into admins (user_id) values ((select amy from u));
insert into places (id, name, slug, category, description, address, area, region, lat, lng, price_band, status, kind)
values
  ('00000000-0000-4000-8000-0000000e0001', 'Wall Climb', 'pk-wall-climb', 'sport', 'Test.',
   '1 Test Road', 'Queenstown', 'central', 1.29, 103.80, 2, 'active', 'climbing'),
  ('00000000-0000-4000-8000-0000000e0002', 'Hidden Draft', 'pk-hidden-draft', 'outdoor', 'Test.',
   '2 Test Road', 'Queenstown', 'central', 1.29, 103.80, 0, 'hidden', 'park');

select tests.ok((select count(*) >= 30 from place_kinds), 'the kinds list is seeded');
select tests.throws($$insert into places (name, slug, category, description, address, area, region, lat, lng, price_band, status, kind)
  values ('X', 'pk-x', 'sport', 'T.', 'A', 'Queenstown', 'central', 1.29, 103.8, 0, 'active', 'not_a_kind')$$,
  'a place cannot have a kind that is not in the list', '23503');
select tests.throws($$update places set website = 'http://insecure.example' where slug = 'pk-wall-climb'$$,
  'websites must be https', '23514');

-- Images: the primary is mirrored into places.photo_* ----------------------------------------------
insert into place_images (place_id, storage_path, is_primary, credit, source_url)
values ('00000000-0000-4000-8000-0000000e0001', 'commons/wall-a.jpg', true, 'A, CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:A.jpg');
select tests.ok((select photo_path = 'commons/wall-a.jpg' and photo_credit = 'A, CC BY 4.0' from places where slug = 'pk-wall-climb'),
  'the primary image becomes the place photo');
insert into place_images (place_id, storage_path, is_primary, display_order, credit)
values ('00000000-0000-4000-8000-0000000e0001', 'commons/wall-b.jpg', false, 1, 'B');
select tests.ok((select photo_path = 'commons/wall-a.jpg' from places where slug = 'pk-wall-climb'),
  'adding a second image keeps the primary');
update place_images set is_primary = true where storage_path = 'commons/wall-b.jpg';
select tests.ok((select count(*) = 1 from place_images where place_id = '00000000-0000-4000-8000-0000000e0001' and is_primary),
  'marking another primary unmarks the first');
select tests.ok((select photo_path = 'commons/wall-b.jpg' and photo_credit = 'B' from places where slug = 'pk-wall-climb'),
  'and the place photo follows the new primary');
delete from place_images where storage_path = 'commons/wall-b.jpg';
select tests.ok((select photo_path = 'commons/wall-a.jpg' from places where slug = 'pk-wall-climb'),
  'removing the primary falls back to the next image');
delete from place_images where storage_path = 'commons/wall-a.jpg';
select tests.ok((select photo_path is null and photo_credit is null from places where slug = 'pk-wall-climb'),
  'removing the last image clears the place photo');
select tests.throws($$insert into place_images (place_id, storage_path) values ('00000000-0000-4000-8000-0000000e0001', '../etc/passwd')$$,
  'storage paths are plain relative paths', '23514');
insert into place_images (place_id, storage_path, is_primary)
values ('00000000-0000-4000-8000-0000000e0001', 'commons/wall-c.jpg', true),
       ('00000000-0000-4000-8000-0000000e0002', 'commons/draft.jpg', true);

-- Who can read and write --------------------------------------------------------------------------
select tests.as_anon();
select tests.ok((select count(*) = 1 from place_images where storage_path = 'commons/wall-c.jpg'), 'anyone can see photos of active places');
select tests.ok((select count(*) = 0 from place_images where storage_path = 'commons/draft.jpg'), 'but not of hidden places');
select tests.ok((select kind = 'climbing' from places where slug = 'pk-wall-climb'), 'the kind is readable');

select tests.login((select bob from u));
select tests.throws($$insert into place_images (place_id, storage_path) values ('00000000-0000-4000-8000-0000000e0001', 'commons/mine.jpg')$$,
  'ordinary users cannot add photos', '42501');
update place_images set is_primary = false where storage_path = 'commons/wall-c.jpg';
delete from place_images where storage_path = 'commons/wall-c.jpg';
select tests.as_owner();
select tests.ok((select is_primary from place_images where storage_path = 'commons/wall-c.jpg'),
  'ordinary users cannot change or remove photos');
select tests.login((select bob from u));
select tests.ok((select count(*) = 0 from admin_place_gaps()), 'ordinary users get no catalogue gaps');
update places set kind = 'park' where slug = 'pk-wall-climb';
select tests.as_owner();
select tests.ok((select kind = 'climbing' from places where slug = 'pk-wall-climb'), 'ordinary users cannot change a kind');

select tests.login((select amy from u));
insert into place_images (place_id, storage_path, display_order) values ('00000000-0000-4000-8000-0000000e0001', 'commons/wall-d.jpg', 2);
update place_images set is_primary = true where storage_path = 'commons/wall-d.jpg';
select tests.ok((select photo_path = 'commons/wall-d.jpg' from places where slug = 'pk-wall-climb'), 'admins add photos and change the primary');
update places set kind = 'court', website = 'https://example.org' where slug = 'pk-wall-climb';
select tests.ok((select kind = 'court' and website = 'https://example.org' from places where slug = 'pk-wall-climb'), 'admins set kind and website');
select tests.ok((select 'opening hours' = any(missing) and images = 2 from admin_place_gaps() where name = 'Wall Climb'),
  'admins see what each place is missing');

select tests.as_owner();
select tests.ok(not has_function_privilege('authenticated', 'public.place_images_sync()', 'execute')
  and not has_function_privilege('anon', 'public.admin_place_gaps()', 'execute')
  and has_table_privilege('anon', 'public.place_kinds', 'select')
  and has_table_privilege('service_role', 'public.place_images', 'select'),
  'privileges are as intended');

rollback;

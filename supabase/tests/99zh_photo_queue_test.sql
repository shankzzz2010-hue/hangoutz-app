-- ADR-076: checked photos are queued by us alone, copied once, and linked with their credit.
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
create temp table u on commit drop as select tests.make_user('pq_1') as id;
grant select on u to authenticated, anon;
insert into places (id, name, slug, category, description, address, area, region, lat, lng, price_band, status)
  values ('00000000-0000-4000-8000-0000000000b1', 'TEST Photo Park', 'test-photo-park', 'outdoor', 'A test.', '1 Test Road', 'Bishan', 'central', 1.35, 103.85, 0, 'active');
create temp table p on commit drop as select id, slug from places where slug = 'test-photo-park';
insert into place_images (place_id, storage_path, is_primary, credit, representative)
  select id, 'commons/stand-in.jpg', true, 'Representative photo', true from p;

select tests.login((select id from u));
select tests.throws('select * from photo_queue', 'nobody can read the queue', '42501');
select tests.throws('select queue_photo(''place'', ''x'', ''x'', ''x'', ''x'', ''x'')', 'or add to it', '42501');
select tests.throws('select * from photo_queue_take(5)', 'or take from it', '42501');
select tests.throws('select photo_queue_done(gen_random_uuid(), null)', 'or finish it', '42501');
select tests.throws('select photo_import_start()', 'or start it', '42501');
select tests.throws('select * from photo_search_due', 'or see what is searched for', '42501');
select tests.throws('select * from photo_search_take(5)', 'or hand out searches', '42501');
select tests.as_owner();
select tests.ok(not has_function_privilege('anon', 'queue_photo(text,text,text,text,text,text)', 'execute')
  and has_function_privilege('service_role', 'photo_queue_take(int)', 'execute')
  and has_function_privilege('service_role', 'photo_queue_done(uuid,text)', 'execute'), 'grants are right');

insert into photo_checks (place_id) select id from places on conflict do nothing;
select tests.ok(not photo_import_start(), 'nothing waiting and nothing due starts nothing');
select tests.throws(format($$select queue_photo('place', %L, 'https://evil.example/a.jpg', 'https://upload.wikimedia.org/t.jpg', 'Someone, CC0', 'https://commons.wikimedia.org/wiki/File:A.jpg')$$, (select slug from p)), 'only the two photo hosts', '23514');
select tests.ok(queue_photo('place', slug, 'https://upload.wikimedia.org/a.jpg', 'https://upload.wikimedia.org/t.jpg', 'Someone, CC0, via Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:A.jpg'), 'a checked photo is queued') from p;
select tests.ok(not queue_photo('place', slug, 'https://upload.wikimedia.org/a.jpg', 'https://upload.wikimedia.org/t.jpg', 'Someone, CC0, via Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:A.jpg'), 'once') from p;
select tests.ok(queue_photo('place', slug, 'https://live.staticflickr.com/b_b.jpg', 'https://live.staticflickr.com/b_z.jpg', 'Other, CC BY 2.0, via Flickr', 'https://www.flickr.com/photos/x/1'), 'and a second one') from p;
select tests.ok(photo_import_start(), 'now there is work');
create temp table j on commit drop as select * from photo_queue_take(5);
select tests.eq((select count(*) from j), 2, 'both are handed out');
select tests.eq((select count(*) from photo_queue_take(5)), 0, 'and not twice');
select photo_queue_done(id, null) from j;
select tests.ok((select photo_path like 'commons/%-%.jpg' and not photo_representative and photo_credit = 'Someone, CC0, via Wikimedia Commons' from places where id = (select id from p)), 'the first replaces the stand-in');
select tests.eq((select count(*) from place_images where place_id = (select id from p) and not representative), 2, 'both are in the gallery');
select tests.ok(not queue_photo('place', slug, 'https://upload.wikimedia.org/a.jpg', 'https://upload.wikimedia.org/t.jpg', 'Someone, CC0, via Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:A.jpg'), 'a photo already there is not queued again') from p;

-- One that keeps failing stops after three tries and links nothing.
insert into opportunities (id, slug, title, type, category, description, organiser_name, source_type, status)
  values ('00000000-0000-4000-8000-0000000000b2', 'test-photo-event', 'TEST Photo Event', 'event', 'arts_culture', 'A test event with a long enough description.', 'TEST', 'admin', 'published');
create temp table o on commit drop as select id, slug from opportunities where slug = 'test-photo-event';
select queue_photo('event', slug, 'https://upload.wikimedia.org/e.jpg', 'https://upload.wikimedia.org/e.jpg', 'Someone, CC0', 'https://commons.wikimedia.org/wiki/File:E.jpg') from o;
do $$ begin for i in 1..3 loop
  perform photo_queue_done(id, 'photo 404') from photo_queue_take(5);
  update photo_queue set taken_at = now() - interval '1 hour' where done_at is null;
end loop; end $$;
select tests.eq((select count(*) from photo_queue_take(5)), 0, 'three tries, then it stops');
select tests.ok(not photo_import_start(), 'and nothing starts it again');
update photo_queue set tries = 0 where done_at is null;
select photo_queue_done(id, null) from photo_queue_take(5);
select tests.ok((select image_path like 'commons/%' and image_credit = 'Someone, CC0' and not image_representative from opportunities where id = (select id from o)), 'an event gets its photo');

-- The weekly search: places short of photos, weekly while there is none, monthly after that.
delete from photo_checks;
select tests.eq((select wanted from photo_search_take(20) where slug = 'test-photo-park'), 1, 'two photos leave one to find');
select tests.eq((select count(*) from photo_search_due where slug = 'test-photo-park'), 0, 'and it is not asked again at once');
update photo_checks set checked_at = now() - interval '10 days';
select tests.eq((select count(*) from photo_search_due where slug = 'test-photo-park'), 0, 'ten days is too soon when it has a photo');
delete from place_images where place_id = (select id from p) and not representative;
select tests.eq((select have from photo_search_due where slug = 'test-photo-park'), 0, 'but not when it has none');
select tests.eq((select count(*) from photo_search_due where name like 'SAMPLE%'), 0, 'sample places are never searched for');
rollback;

-- v4 release 6: finds, drafts, the review, and the weekly check.
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
select tests.activate_samples(3);
create temp table u on commit drop as select n, tests.make_user('rd_' || n) as id from generate_series(1, 5) n;
create temp table made (tag text primary key, id uuid) on commit drop;
grant select on u to authenticated, anon, service_role;
grant select, insert on made to authenticated, service_role;
grant select on made to anon;
create function pg_temp.uid(k int) returns uuid language sql as 'select id from u where n = k';
create function pg_temp.did(t text) returns uuid language sql as 'select id from made where tag = t';
-- 1 admin, 2 finds things (adult), 3 finds things (15), 4 a friend of 3, 5 a stranger.
insert into admins (user_id) values (pg_temp.uid(1));
insert into friendships (requester_id, addressee_id, status) values (pg_temp.uid(3), pg_temp.uid(4), 'accepted');
update profile_private set birth_year = extract(year from now())::int - 30 where user_id = pg_temp.uid(2);
insert into profile_private (user_id, birth_year) values (pg_temp.uid(2), extract(year from now())::int - 30),
  (pg_temp.uid(3), extract(year from now())::int - 15)
  on conflict (user_id) do update set birth_year = excluded.birth_year;

-- Closed tables
select tests.login(pg_temp.uid(2));
select tests.throws('select * from radar_drafts', 'drafts are not a table to read', '42501');
select tests.throws('select * from radar_missing', 'nor what is missing', '42501');
select tests.throws('select * from radar_scouts', 'nor who is a scout', '42501');
select tests.throws('select * from radar_sources', 'nor the sources', '42501');
select tests.throws('select radar_queue()', 'the review is for admins', '42501');
select tests.throws('select radar_overview()', 'so is the overview', '42501');
select tests.throws('select radar_start()', 'nobody starts a run from the app', '42501');
select tests.throws('select radar_claim(gen_random_uuid())', 'or claims one', '42501');
select tests.as_anon();
select tests.throws($$select send_find('{"name": "Cave", "why": "It is a very good cave.", "address": "1 A St"}')$$, 'visitors cannot send a find', '42501');

-- Sending a find
select tests.login(pg_temp.uid(2));
insert into made select 'cave', send_find('{"name": "  Quiet   Print Room ", "why": "You can print your own poster here.", "link": "https://example.com/print",
  "address": "1 Test Street Singapore 123456", "postal_code": "123456", "lat": 1.30, "lng": 103.80, "area": "Queenstown", "region": "central", "credit": true}');
select tests.ok((select name = 'Quiet Print Room' and status = 'waiting' from my_finds()), 'it is on your list, waiting');
select tests.eq((select count(*) from places where name = 'Quiet Print Room'), 0, 'and not live');
select tests.throws($$select send_find('{"name": "X", "why": "It is a very good place.", "link": "https://a.example.com"}')$$, 'a name is needed', '22023');
select tests.throws($$select send_find('{"name": "Place", "why": "Nice", "link": "https://a.example.com"}')$$, 'and a line', '22023');
select tests.throws($$select send_find('{"name": "Place", "why": "It is a very good place."}')$$, 'and where or a link', '22023');
select tests.throws($$select send_find('{"name": "Place", "why": "It is a very good place.", "link": "http://a.example.com"}')$$, 'a safe link', '22023');
select tests.throws($$select send_find('{"name": "Place", "why": "It is a fucking good place.", "link": "https://a.example.com"}')$$, 'a clean one', '22023');
select tests.login(pg_temp.uid(3));
insert into made select 'teen', send_find('{"name": "Secret Skate Spot", "why": "Smooth floor and lots of shade.", "link": "https://example.com/skate",
  "address": "2 Test Street", "lat": 1.31, "lng": 103.81, "area": "Bishan", "region": "central", "credit": true}');
select tests.eq((select count(*) from my_finds()), 1, 'you see only your own finds');
select withdraw_find(pg_temp.did('cave'));
insert into made select 'gone', send_find('{"name": "Wrong one", "why": "I sent this by mistake, sorry.", "link": "https://example.com/oops"}');
select withdraw_find(pg_temp.did('gone'));
select tests.eq((select count(*) from my_finds()), 1, 'you can take a waiting one back');
select tests.ok(export_my_data() -> 'finds' -> 0 ->> 'name' = 'Secret Skate Spot', 'your data copy has your finds');
select tests.login(pg_temp.uid(2));
select tests.eq((select count(*) from my_finds()), 1, 'nobody takes back someone else''s');
do $$ begin for i in 1..9 loop perform send_find(jsonb_build_object('name', 'Find ' || i, 'why', 'A line that is long enough.', 'link', 'https://example.com/' || i)); end loop; end $$;
select tests.throws($$select send_find('{"name": "Eleven", "why": "A line that is long enough.", "link": "https://example.com/11"}')$$, 'ten a day', '54000');

-- A checked photo goes live with the thing
reset role;
insert into radar_drafts (key, origin, target, name, why, description, category, address, area, region, lat, lng, price_type, source_url, photo_path, photo_credit, photo_source_url)
values ('t:pic-place', 'research', 'place', 'Photo Place', 'It has a photo we checked.', 'A place.', 'outdoor', '3 Test Street', 'Bishan', 'central', 1.36, 103.85, 'free', 'https://example.com/pic', 'radar/photo-place.jpg', 'A Person, CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:X.jpg'),
  ('t:pic-event', 'research', 'event', 'Photo Event', 'It has a photo we checked.', 'An event, held weekly.', 'outdoors', null, null, null, null, null, 'free', 'https://example.com/pic2', 'radar/photo-event.jpg', 'A Person, CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:Y.jpg'),
  ('t:pic-turned', 'research', 'place', 'Turned Event', 'It started as a place here.', 'An event, held weekly.', 'outdoor', null, null, null, null, null, 'free', 'https://example.com/pic3', 'radar/photo-turned.jpg', 'A Person, CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:Z.jpg');
update radar_drafts set when_text = 'Saturdays, 9am' where key in ('t:pic-event', 't:pic-turned');
create temp table pics as select key, id from radar_drafts where key like 't:pic-%';
grant select on pics to authenticated;
select tests.login(pg_temp.uid(1));
select radar_approve(id) from pics where key <> 't:pic-turned';
select tests.ok((select photo_path = 'radar/photo-place.jpg' and photo_credit like 'A Person%' from places where name = 'Photo Place'), 'a place goes live with its photo and credit');
select tests.ok((select image_path = 'radar/photo-event.jpg' and image_credit like 'A Person%' and when_text = 'Saturdays, 9am' from opportunities where title = 'Photo Event'), 'and so does an event');
select radar_edit((select id from pics where key = 't:pic-turned'), '{"target": "event", "category": "outdoors"}');
select radar_approve((select id from pics where key = 't:pic-turned'));
select tests.ok((select image_path is null from opportunities where title = 'Turned Event'), 'a photo is dropped when a place turns out to be an event');

-- Scouts first, no names given away
select tests.login(pg_temp.uid(1));
select radar_set_scout('@rd_3', true);
select tests.ok(radar_queue() -> 0 ->> 'name' = 'Secret Skate Spot' and (radar_queue() -> 0 ->> 'scout')::boolean, 'a scout''s find comes first');
select tests.ok(radar_queue()::text not like '%finder_id%' and radar_queue()::text not like '%' || pg_temp.uid(2) || '%', 'the queue does not say who sent what');
select tests.throws($$select radar_set_scout('nobody_here', true)$$, 'a scout is somebody', 'P0002');

-- Approve
select tests.throws($$select radar_approve(pg_temp.did('cave'))$$, 'not without its kind', '22023');
select radar_edit(pg_temp.did('cave'), '{"category": "workshop", "kind": "workshop", "finder_id": null, "status": "approved", "origin": "research"}');
select tests.ok((select x ->> 'origin' = 'person' and x ->> 'status' = 'waiting' from jsonb_array_elements(radar_queue()) x where (x ->> 'id')::uuid = pg_temp.did('cave')), 'an edit cannot change who sent it or approve it');
select tests.throws($$select radar_approve(pg_temp.did('cave'))$$, 'nor with a price we do not know', '22023');
select radar_edit(pg_temp.did('cave'), '{"price_type": "paid", "price_min": 20, "price_max": 30, "price_text": "$20 to $30"}');
insert into made select 'cave_place', (radar_approve(pg_temp.did('cave')) ->> 'place_id')::uuid;
select tests.ok((select price_band = 3 and status = 'active' and last_verified_at is not null and description like '%Price: $20 to $30' from places where id = pg_temp.did('cave_place')), 'approved: a place, with its price');
select tests.ok((select why = 'You can print your own poster here.' and source_url = 'https://example.com/print' from discovery_facts where place_id = pg_temp.did('cave_place')), 'with why and where we read it');
select tests.throws($$select radar_approve(pg_temp.did('cave'))$$, 'only once', 'P0002');
select tests.ok((radar_overview() ->> 'this_week')::int = 4, 'it counts towards this week');
select radar_edit(pg_temp.did('teen'), '{"category": "sport", "price_type": "free"}');
insert into made select 'teen_place', (radar_approve(pg_temp.did('teen')) ->> 'place_id')::uuid;
select radar_skip((select (x ->> 'id')::uuid from jsonb_array_elements(radar_queue()) x where x ->> 'name' = 'Find 1'));
select tests.ok(radar_queue()::text not like '%"Find 1"%', 'skipped: gone from the queue');

-- Credit
select tests.as_anon();
select tests.ok(found_by(pg_temp.did('cave_place')) is not null, 'an adult who asked for it is named');
select tests.ok(found_by(pg_temp.did('teen_place')) is null, 'someone under 18 is not');
select tests.login(pg_temp.uid(5));
select tests.ok(found_by(pg_temp.did('teen_place')) is null, 'not to a stranger either');
select tests.login(pg_temp.uid(4));
select tests.ok(found_by(pg_temp.did('teen_place')) is not null, 'only to a friend');

-- What is missing
select note_missing('Mermaid  swimming', 'Bishan'), note_missing('mermaid swimming', 'Bishan');
select note_missing('call 91234567'), note_missing('dinner with sarah'), note_missing('me@example.com'), note_missing('my house');
select tests.login(pg_temp.uid(1));
select tests.ok(radar_overview() -> 'missing' = '[]'::jsonb, 'twice is not yet a pattern');
select tests.login(pg_temp.uid(5));
select note_missing('mermaid swimming', 'Bishan');
select tests.as_owner();
select tests.eq((select count(*) from radar_missing), 1, 'only plain names of things are kept');
select tests.eq((select count(*) from information_schema.columns where table_name = 'radar_missing' and column_name ~ 'user|who|by'), 0, 'with nobody attached');
select tests.login(pg_temp.uid(1));
select tests.ok(radar_overview() -> 'missing' -> 0 ->> 'words' = 'mermaid swimming', 'three times is');

-- Sources and the weekly check
select tests.throws($$select radar_save_source('{"name": "A museum", "url": "https://museum.example.com/feed", "how": "rss", "active": true}')$$, 'nothing is read before its terms are', '23514');
insert into made select 'src', radar_save_source('{"name": "A museum", "kind": "museum", "url": "https://museum.example.com/feed", "how": "rss", "active": true, "terms_checked_on": "2026-12-25", "terms_note": "Feed offered for reuse"}');
select tests.as_owner();
insert into made select 'run', radar_start();
select tests.as_service();
select tests.ok(radar_claim(gen_random_uuid()) is null, 'a made-up ticket gets nothing');
select tests.ok(jsonb_array_length(radar_claim(pg_temp.did('run'))) = 1, 'the ticket gets the list');
select tests.ok(radar_claim(pg_temp.did('run')) is null, 'once');
select tests.eq(radar_report(pg_temp.did('run'), pg_temp.did('src'), 'Read', jsonb_build_array(
  jsonb_build_object('key', 'a', 'name', 'Night of prints', 'starts_on', current_date + 10, 'url', 'https://museum.example.com/a'),
  jsonb_build_object('key', 'b', 'name', 'Broken', 'starts_on', 'not a date'),
  jsonb_build_object('key', 'c', 'name', 'Long over', 'starts_on', current_date - 10))), 2, 'good entries are kept, a broken one is left out');
select tests.eq(radar_report(pg_temp.did('run'), pg_temp.did('src'), 'Read', '[{"key": "a", "name": "Night of prints"}]'), 0, 'the same one is not added twice');
select tests.throws($$select radar_report(gen_random_uuid(), pg_temp.did('src'), 'x', '[]')$$, 'no run, no drafts', '42501');
select tests.as_owner();
select tests.eq((select count(*) from opportunities where title = 'Night of prints'), 0, 'they are drafts, never live');
select tests.login(pg_temp.uid(1));
select tests.ok(radar_queue()::text like '%Night of prints%' and radar_queue()::text not like '%Long over%', 'one that is over is not shown');
select tests.throws($$select radar_approve((select (x ->> 'id')::uuid from jsonb_array_elements(radar_queue()) x where x ->> 'name' = 'Night of prints'))$$, 'a found title alone is not enough', '22023');
select tests.as_owner();
select radar_tidy();
select tests.eq((select count(*) from radar_drafts where name = 'Long over' and status = 'expired'), 1, 'and it is tidied away');

-- Events, and back to review after 90 days
select tests.login(pg_temp.uid(1));
select radar_edit(id, '{"category": "arts_culture", "why": "A whole evening of making prints.", "ends_on": ""}') from (select (x ->> 'id')::uuid id from jsonb_array_elements(radar_queue()) x where x ->> 'name' = 'Night of prints') q;
insert into made select 'event', (radar_approve(id) ->> 'opportunity_id')::uuid from (select (x ->> 'id')::uuid id from jsonb_array_elements(radar_queue()) x where x ->> 'name' = 'Night of prints') q;
select tests.ok((select status = 'published' and source_type = 'external' and organiser_name = 'A museum' and verified_at is not null from opportunities where id = pg_temp.did('event')), 'an approved event is a listing with its source');
select tests.ok((radar_rechecks() ->> 'total')::int = 0, 'nothing is due yet');
select tests.as_owner();
update places set last_verified_at = current_date - 120, created_at = now() - interval '200 days' where id in (pg_temp.did('cave_place'), pg_temp.did('teen_place'));
update discovery_facts set checked_on = current_date - 120 where place_id in (pg_temp.did('cave_place'), pg_temp.did('teen_place'));
select tests.login(pg_temp.uid(1));
select tests.ok((radar_rechecks() ->> 'total')::int = 2, 'after 90 days they come back');
select radar_recheck('place', pg_temp.did('cave_place'), true), radar_recheck('place', pg_temp.did('teen_place'), false);
select tests.ok((radar_rechecks() ->> 'total')::int = 0, 'until somebody looks');
select tests.as_owner();
select tests.ok((select status = 'active' from places where id = pg_temp.did('cave_place')) and (select status = 'closed' from places where id = pg_temp.did('teen_place')), 'still true stays, no longer true is closed, not deleted');
select tests.login(pg_temp.uid(5));
select tests.throws($$select radar_recheck('place', pg_temp.did('cave_place'), false)$$, 'only admins do that', '42501');
rollback;

-- The researched drafts load, twice, and none is live.
begin;
\ir ../seed/discoveries.sql
select tests.ok((select count(*) >= 80 from radar_drafts), 'at least 80 drafts');
create temp table once on commit drop as select count(*) n from radar_drafts;
\ir ../seed/discoveries.sql
select tests.ok((select count(*) from radar_drafts) = (select n from once), 'loading them again adds none');
select tests.eq((select count(*) from radar_drafts where status <> 'waiting' or source_url is null or checked_on is null), 0, 'all waiting, all with a source and a check date');
select tests.eq((select count(*) from radar_sources where active), 0, 'no page is read automatically');
rollback;

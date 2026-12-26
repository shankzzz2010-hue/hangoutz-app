-- v4 release 7: a shared plan holds no private field, and nothing goes up unseen.
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
select tests.activate_samples(4);
create temp table u on commit drop as select n, tests.make_user('pp_' || n) as id from generate_series(1, 6) n;
create temp table made (tag text primary key, id uuid) on commit drop;
grant select on u to authenticated, anon;
grant select, insert on made to authenticated;
create function pg_temp.uid(k int) returns uuid language sql as 'select id from u where n = k';
create function pg_temp.did(t text) returns uuid language sql as 'select id from made where tag = t';
-- 1 shares, 2 is a friend in the plan, 3 and 4 strangers, 5 another stranger, 6 admin.
insert into admins (user_id) values (pg_temp.uid(6));
update profiles set display_name = 'Zebedee Quill' where id = pg_temp.uid(1);
update profiles set display_name = 'Marigold Finch' where id = pg_temp.uid(2);
insert into places (name, slug, category, description, address, area, region, lat, lng, price_band, status, source, adults_only)
values ('Test Gallery', 'pp-gallery', 'museum', 'x', '1 A Street', 'Bishan', 'central', 1.35, 103.85, 1, 'active', 'admin', false),
  ('Test Hawker', 'pp-hawker', 'hawker', 'x', '2 A Street', 'Bishan', 'central', 1.35, 103.85, 1, 'active', 'admin', false),
  ('Zebedee House', 'pp-house', 'outdoor', 'x', 'Blk 9 Secret Road', 'Bishan', 'central', 1.35, 103.85, 1, 'active', 'community', false),
  ('Test Bar', 'pp-bar', 'restaurant', 'x', '3 A Street', 'Bishan', 'central', 1.35, 103.85, 1, 'active', 'admin', true);
insert into made select replace(slug, 'pp-', ''), id from places where slug like 'pp-%';
insert into groups (name, owner_id) values ('Wombat Club', pg_temp.uid(1));
-- Every field a real plan has is filled with something private, so a leak of any one shows.
insert into plans (creator_id, group_id, title, starts_at, status, summary, budget_per_person, tags, areas, original_snapshot, share_code)
values (pg_temp.uid(1), (select id from groups where name = 'Wombat Club'), 'SECRETTITLE for Marigold', '2026-01-10 10:07+08', 'locked', 'SECRETSUMMARY', 77.77,
  '{SECRETTAG}', '{SECRETAREA}', '{"start": "SECRETSTART"}', 'SECRETco');
insert into made select 'plan', id from plans where title like 'SECRETTITLE%';
insert into plan_invitees (plan_id, user_id) values (pg_temp.did('plan'), pg_temp.uid(2));
insert into plan_stops (plan_id, position, starts_at, place_id, name, address, lat, lng, note, duration_minutes, travel_minutes, cost_per_person, alternatives, provider, provider_place_id, stop_kind, provenance)
values (pg_temp.did('plan'), 1, '2026-01-10 10:07+08', pg_temp.did('gallery'), 'SECRETNAME', 'SECRETADDRESS', 1.234567, 103.765432, 'SECRETNOTE', 97, 13, 8.88, '["SECRETALT"]', 'catalogue', 'SECRETPROVIDER', 'activity', '{"venue": "SECRETPROV"}'),
  (pg_temp.did('plan'), 2, '2026-01-10 12:30+08', pg_temp.did('hawker'), 'SECRETNAME', 'SECRETADDRESS', 1.234567, 103.765432, 'SECRETNOTE', 60, 20, 6.66, '[]', 'catalogue', 'x', 'meal', null),
  (pg_temp.did('plan'), 3, '2026-01-10 14:00+08', null, 'My home', 'Blk 1 SECRETADDRESS', 1.234567, 103.765432, 'SECRETNOTE', 60, 20, null, '[]', 'onemap', null, null, null),
  (pg_temp.did('plan'), 4, '2026-01-10 16:00+08', pg_temp.did('house'), 'Zebedee House', 'Blk 9', 1.234567, 103.765432, null, 60, 20, null, '[]', 'user', null, null, null);

-- Closed
select tests.login(pg_temp.uid(3));
select tests.throws('select * from public_plans', 'the copies are not a table to read', '42501');
select tests.throws('select * from public_plan_uses', 'nor who used one', '42501');
select tests.throws('select * from public_plan_hearts', 'nor who hearted one', '42501');
select tests.throws('select * from public_plan_reports', 'nor who reported one', '42501');
select tests.throws($$select _public_copy(pg_temp.did('plan'))$$, 'nobody copies a plan by hand', '42501');
select tests.throws($$select preview_public_plan(pg_temp.did('plan'))$$, 'only the person who made it can look at a preview', '42501');
select tests.throws($$select post_public_plan(pg_temp.did('plan'))$$, 'or post it', '42501');
select tests.throws('select public_plan_queue()', 'the review is for admins', '42501');
select tests.login(pg_temp.uid(2));
select tests.throws($$select post_public_plan(pg_temp.did('plan'))$$, 'a friend in the plan cannot post it either', '42501');
select tests.as_anon();
select tests.throws('select public_plans_feed()', 'signed-out visitors do not see them', '42501');

-- The preview, then the post
select tests.login(pg_temp.uid(1));
create temp table pre on commit drop as select preview_public_plan(pg_temp.did('plan')) as j;
grant select on pre to authenticated;
select tests.ok((select j -> 'left_out' = '[{"name": "My home", "why": "private"}, {"name": "Zebedee House", "why": "added"}]' from pre), 'a private pin and a place a member added stay out, and the person is told');
select tests.ok((select not (j ->> 'read_first')::boolean from pre), 'our own places and no words need no reading');
select tests.throws($$select post_public_plan(pg_temp.did('plan'), 'Day out with Marigold')$$, 'a friend''s name is refused', '22023');
select tests.throws($$select post_public_plan(pg_temp.did('plan'), null, 'Love, Zebedee')$$, 'and your own', '22023');
select tests.throws($$select post_public_plan(pg_temp.did('plan'), 'The wombat club special')$$, 'and the group''s', '22023');
select tests.throws($$select post_public_plan(pg_temp.did('plan'), null, 'Meet at 123456 first')$$, 'and a postal code', '22023');
select tests.throws($$select post_public_plan(pg_temp.did('plan'), null, 'See https://a.example.com')$$, 'and a link', '22023');
select tests.throws($$select post_public_plan(pg_temp.did('plan'), 'A fucking good day')$$, 'and a swear word', '22023');
insert into made select 'copy', (post_public_plan(pg_temp.did('plan')) ->> 'id')::uuid;
select tests.throws($$select post_public_plan(pg_temp.did('plan'))$$, 'one copy of a plan at a time', '23505');

select tests.login(pg_temp.uid(3));
create temp table seen on commit drop as select public_plans_feed() as j;
grant select on seen to authenticated;
select tests.eq((select count(*) from seen), 1, 'a stranger sees it');
select tests.ok((select s.j - 'id' - 'mine' - 'hearted' = p.j -> 'plan' from seen s, pre p), 'and it is exactly the preview');
-- The leak tests. A new field here must be a decision, so both lists are written out.
select tests.ok((select array_agg(k order by k) = '{budget,half_hours,hearted,id,mine,note,stops,time_of_day,title,vibe}' from seen, jsonb_object_keys(j) k), 'no field but the ones on the list');
select tests.ok((select bool_and(k in ('place_id', 'listing_id', 'google_place_id', 'kind', 'minutes')) from seen, jsonb_array_elements(j -> 'stops') s, jsonb_object_keys(s) k), 'nor on a stop');
select tests.ok((select j::text !~* 'secret|zebedee|marigold|wombat|pp_|2026|10:07|1\.23|103\.7|77\.7|8\.88|house|home' from seen), 'nothing private in it anywhere');
select tests.ok((select j::text not like '%' || pg_temp.uid(1) || '%' and j::text not like '%' || pg_temp.uid(2) || '%' and j::text not like '%' || pg_temp.did('plan') || '%' from seen), 'and no id of a person or of the real plan');
select tests.ok((select j ->> 'mine' = 'false' from seen), 'it does not say whose');
select tests.ok((select j ->> 'time_of_day' = 'morning' and j ->> 'budget' = 'under_20' and (j ->> 'half_hours')::int = 7 from seen), 'morning, about three and a half hours, under $20');
select tests.ok((select j -> 'stops' -> 0 ->> 'minutes' = '90' and j -> 'stops' -> 1 ->> 'kind' = 'lunch' from seen), 'lengths are rounded, and a meal says which');
select tests.as_owner();
select tests.ok((select array_agg(column_name::text order by column_name) = '{budget,cleared_at,created_at,half_hours,id,live_from,note,plan_id,poster_id,status,stops,time_of_day,title,vibe}'
  from information_schema.columns where table_schema = 'public' and table_name = 'public_plans'), 'the table holds nothing new either');
select tests.throws($$update public_plans set stops = jsonb_set(stops, '{0,note}', '"hi"')$$, 'and refuses any other field on a stop', '23514');

-- Later changes to the real plan never reach the copy
update plan_stops set name = 'SECRETLATER', note = 'SECRETLATER' where plan_id = pg_temp.did('plan');
update plans set title = 'SECRETLATER' where id = pg_temp.did('plan');

-- How long, which listing and our price range are kept when the planner saves, and go when the stop moves
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status)
values ('pp-show', 'Long show', 'event', 'sports_fitness', 'A long show in the gallery, all year.', 'Test', 'admin', 'published');
insert into made select 'listing', id from opportunities where slug = 'pp-show';
insert into plans (creator_id, title, starts_at, status, share_code) values (pg_temp.uid(1), 'Six', now() - interval '3 days', 'locked', 'ppsix001');
insert into made select 'six', id from plans where share_code = 'ppsix001';
insert into plan_stops (plan_id, position, place_id, name) values (pg_temp.did('six'), 1, pg_temp.did('gallery'), 'a'), (pg_temp.did('six'), 2, null, 'b');
select tests.login(pg_temp.uid(1));
select set_plan_stop_sources(pg_temp.did('six'), jsonb_build_array(
  jsonb_build_object('provider', 'catalogue', 'stop_kind', 'activity', 'minutes', 120, 'provenance', '{"range": {"min": 0, "max": 10}}'::jsonb),
  jsonb_build_object('provider', 'catalogue', 'stop_kind', 'activity', 'minutes', 9999, 'listing_id', pg_temp.did('listing'), 'provenance', '{"range": {"min": 5, "max": 10}}'::jsonb)));
select tests.as_owner();
select tests.ok((select array_agg(duration_minutes order by position) = '{120,null}' and bool_or(listing_id = pg_temp.did('listing')) from plan_stops where plan_id = pg_temp.did('six')), 'the planner''s length and listing are kept, a silly length is not');
select tests.ok((select _public_copy(pg_temp.did('six')) #>> '{copy,stops,0,minutes}' = '120'), 'and the copy uses them');
update plan_stops set name = 'My home' where plan_id = pg_temp.did('six') and position = 2;
select tests.ok((select provider is null and listing_id is null and provenance is null from plan_stops where plan_id = pg_temp.did('six') and position = 2), 'a stop moved elsewhere loses its old source');
select tests.ok((select _public_copy(pg_temp.did('six')) -> 'left_out' = '[{"name": "My home", "why": "private"}]'), 'so it is private again');
select tests.ok((select _public_copy(pg_temp.did('six')) #>> '{copy,budget}' = 'under_20'), 'the price is the top of our own range');

-- Hearts, uses, the private thank-you
select tests.login(pg_temp.uid(3));
select heart_public_plan(pg_temp.did('copy'), true);
select tests.ok((select (public_plans_feed(pg_temp.did('copy')) ->> 'hearted')::boolean), 'you can heart it');
select use_public_plan(pg_temp.did('copy'));
select use_public_plan(pg_temp.did('copy'));
select tests.throws($$select take_down_public_plan(pg_temp.did('copy'))$$, 'only the person who shared it takes it down', 'P0002');
select tests.login(pg_temp.uid(1));
select use_public_plan(pg_temp.did('copy'));
select tests.ok((select used = 1 and status = 'live' and plan_id = pg_temp.did('plan') from my_public_plans()), 'one person used it: twice is once, and your own does not count');
select tests.ok(export_my_data() -> 'shared_plans' -> 0 ->> 'state' = 'live', 'your data copy has it');
select tests.throws($$select report_public_plan(pg_temp.did('copy'), 'spam')$$, 'nobody reports their own', '22023');

-- Reports, and the review
select tests.login(pg_temp.uid(3)); select report_public_plan(pg_temp.did('copy'), 'personal_info');
select tests.login(pg_temp.uid(6));
select tests.ok((select not waiting and reports = '{personal_info}' and plan::text not like '%' || pg_temp.uid(1) || '%' from public_plan_queue()), 'one report puts it in the review, without who shared it');
select tests.login(pg_temp.uid(4)); select report_public_plan(pg_temp.did('copy'), 'wrong');
select tests.login(pg_temp.uid(5)); select report_public_plan(pg_temp.did('copy'), 'other');
select tests.eq((select count(*) from public_plans_feed()), 0, 'three reports hide it');
select tests.login(pg_temp.uid(6));
select review_public_plan(pg_temp.did('copy'), true);
select tests.eq((select count(*) from public_plans_feed()), 1, 'an admin can put it back');
select review_public_plan(pg_temp.did('copy'), false);
select tests.eq((select count(*) from public_plans_feed()), 0, 'or take it down');
select tests.login(pg_temp.uid(1));
select tests.throws($$select post_public_plan(pg_temp.did('plan'))$$, 'and then it stays down', '42501');

-- Words and Google places wait for a person
select tests.as_owner();
insert into plans (creator_id, title, starts_at, status, share_code) values (pg_temp.uid(1), 'Two', now() + interval '3 days', 'locked', 'pptwo001'),
  (pg_temp.uid(1), 'Three', now() - interval '3 days', 'voting', 'ppthree1'), (pg_temp.uid(1), 'Four', now() + interval '3 days', 'voting', 'ppfour01'),
  (pg_temp.uid(1), 'Five', now() - interval '3 days', 'locked', 'ppfive01');
insert into made select lower(title), id from plans where creator_id = pg_temp.uid(1) and title in ('Two', 'Three', 'Four', 'Five');
insert into plan_stops (plan_id, position, starts_at, place_id, name, provider, provider_place_id)
values (pg_temp.did('two'), 1, now() + interval '3 days', pg_temp.did('gallery'), 'a', null, null), (pg_temp.did('two'), 2, null, pg_temp.did('hawker'), 'b', null, null),
  (pg_temp.did('three'), 1, now() - interval '3 days', pg_temp.did('gallery'), 'a', null, null), (pg_temp.did('three'), 2, null, null, 'SECRETWORDS', 'google_places', 'ChIJabcdefghij123'),
  (pg_temp.did('four'), 1, now() + interval '3 days', pg_temp.did('gallery'), 'a', null, null), (pg_temp.did('four'), 2, null, pg_temp.did('hawker'), 'b', null, null),
  (pg_temp.did('five'), 1, now() - interval '3 days', pg_temp.did('gallery'), 'a', null, null), (pg_temp.did('five'), 2, null, pg_temp.did('bar'), 'b', null, null);
select tests.login(pg_temp.uid(1));
select tests.throws($$select post_public_plan(pg_temp.did('four'))$$, 'an open plan that has not happened cannot go up', '22023');
select tests.ok((select (post_public_plan(pg_temp.did('two')) ->> 'live_now')::boolean = false), 'a plan still to come waits until its day is over');
select tests.eq((select count(*) from public_plans_feed()), 0, 'so nobody sees it yet');
select tests.ok((select post_public_plan(pg_temp.did('three'), 'Art and a bite', 'Go before noon, it is quieter.', 'arty') ->> 'status' = 'review'), 'words and a Google place are read first');
select tests.eq((select count(*) from public_plans_feed()), 0, 'and not shown meanwhile');
select tests.login(pg_temp.uid(6));
select tests.ok((select plan::text not like '%SECRET%' and plan ->> 'title' = 'Art and a bite' from public_plan_queue() where waiting), 'the admin reads just the copy');
select review_public_plan((select id from public_plan_queue()), true);
select tests.eq((select count(*) from public_plans_feed()), 1, 'then it goes up');

-- Bars stay out of sight for the young
select tests.login(pg_temp.uid(1));
select tests.throws($$select post_public_plan(pg_temp.did('five'))$$, 'three a day', '54000');
select tests.as_owner();
delete from action_log where user_id = pg_temp.uid(1);
select tests.login(pg_temp.uid(1));
select tests.throws($$select post_public_plan(pg_temp.did('five'), null, null, 'nonsense')$$, 'a mood is one of ours', '23514');
insert into made select 'barcopy', (post_public_plan(pg_temp.did('five')) ->> 'id')::uuid;
select tests.as_owner();
insert into profile_private (user_id, birth_year) values (pg_temp.uid(3), extract(year from now())::int - 15), (pg_temp.uid(4), extract(year from now())::int - 30)
  on conflict (user_id) do update set birth_year = excluded.birth_year;
select tests.login(pg_temp.uid(3));
select tests.eq((select count(*) from public_plans_feed(pg_temp.did('barcopy'))), 0, 'someone of 15 never sees a plan with a bar');
select tests.throws($$select use_public_plan(pg_temp.did('barcopy'))$$, 'nor uses it', 'P0002');
select tests.login(pg_temp.uid(4));
select tests.eq((select count(*) from public_plans_feed(pg_temp.did('barcopy'))), 1, 'an adult does');
select tests.login(pg_temp.uid(1));
select take_down_public_plan(pg_temp.did('barcopy'));
select tests.login(pg_temp.uid(4));
select tests.eq((select count(*) from public_plans_feed(pg_temp.did('barcopy'))), 0, 'the person who shared it can take it down at once');

-- An account that goes takes its shared plans with it
select tests.as_owner();
delete from auth.users where id = pg_temp.uid(1);
select tests.eq((select count(*) from public_plans), 0, 'deleting the account deletes them');
rollback;

-- "Added by @username" on photos, and photos on events from the person who posted them (ADR-079).
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
create temp table u on commit drop as select n, tests.make_user('lp_' || n) as id from generate_series(1, 5) n;
grant select on u to authenticated, anon, service_role;
create function pg_temp.uid(k int) returns uuid language sql as 'select id from u where n = k';
create function pg_temp.f() returns text language sql volatile as $$select 'community/' || gen_random_uuid() || '.jpg'$$;
create temp table l (tag text primary key, id uuid) on commit drop;
grant select, insert on l to authenticated, anon;
create function pg_temp.lid(t text) returns uuid language sql as 'select id from l where tag = t';
create function pg_temp.pic(t text) returns text language sql as
  $$select coalesce((select image_path from public.opportunities where id = pg_temp.lid(t)), 'none')$$;
create function pg_temp.by(t text) returns text language sql as
  $$select coalesce((select image_credit from public.opportunities where id = pg_temp.lid(t)), 'none')$$;

select tests.login(pg_temp.uid(1));
with made as (insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, audience, is_online, price_type)
  values ('lp-chess', 'Chess night', 'event', 'games_hobbies', 'Bring a friend and learn a new opening together.', 'The chess lot', 'community', 'pending', 'friends', true, 'free') returning id)
insert into l select 'friends', id from made;
with made as (insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, audience, is_online, price_type)
  values ('lp-run', 'Sunday run', 'event', 'sports_fitness', 'An easy run for everyone who wants to come along.', 'The run lot', 'community', 'pending', 'public', true, 'free') returning id)
insert into l select 'public', id from made;
select tests.ok(my_listing_photo(pg_temp.lid('friends')) = 'none', 'you can add one to what you posted');
select tests.throws($$select add_listing_photo(pg_temp.lid('friends'), '../x.jpg')$$, 'only an uploaded file', '22023');
select add_listing_photo(pg_temp.lid('friends'), pg_temp.f());
select tests.ok(pg_temp.pic('friends') like 'community/%', 'it is the event''s picture at once');
select tests.ok(pg_temp.by('friends') = 'Added by @lp_1', 'with the username of who added it');
select tests.ok(add_listing_photo(pg_temp.lid('friends'), pg_temp.f()) like 'community/%', 'a new one takes its place and names the old file');
select tests.throws($$select * from listing_photos$$, 'the record itself cannot be read', '42501');
select add_listing_photo(pg_temp.lid('public'), pg_temp.f());

select tests.login(pg_temp.uid(2));
select tests.ok(my_listing_photo(pg_temp.lid('public')) is null, 'nobody else''s to change');
select tests.throws($$select add_listing_photo(pg_temp.lid('public'), pg_temp.f())$$, 'nor by asking', '42501');
select tests.throws($$select remove_listing_photo(pg_temp.lid('public'))$$, 'nor take down', 'P0002');
select tests.throws($$select set_listing_photo(pg_temp.lid('public'), pg_temp.f(), pg_temp.uid(2))$$, 'the inner step is closed', '42501');
select tests.throws($$select photo_byline(pg_temp.uid(1))$$, 'and names are not handed out', '42501');

-- Published: the picture may still change, and nothing else may.
select tests.as_owner();
update opportunities set status = 'published' where id = pg_temp.lid('public');
insert into admins (user_id) values (pg_temp.uid(5));
select tests.login(pg_temp.uid(1));
select add_listing_photo(pg_temp.lid('public'), pg_temp.f());
select tests.ok(pg_temp.pic('public') like 'community/%', 'a published event can get a new picture');
do $$ begin
  begin update public.opportunities set title = 'Something else' where slug = 'lp-run'; exception when others then null; end;
end $$;
select tests.ok((select title from opportunities where slug = 'lp-run') = 'Sunday run', 'but not a new title');

-- Reports
select tests.login(pg_temp.uid(2)); select report_listing_photo(pg_temp.lid('public'), 'wrong');
select tests.ok(pg_temp.pic('public') <> 'none', 'one report is not enough');
select tests.login(pg_temp.uid(3)); select report_listing_photo(pg_temp.lid('public'), 'wrong');
select tests.ok(pg_temp.pic('public') = 'none', 'two are');
select tests.eq((select count(*) from admin_listing_photo_reports()), 0, 'only admins read the queue');
select tests.throws($$select admin_listing_photo_decide(pg_temp.lid('public'), true)$$, 'or decide', '42501');
select tests.login(pg_temp.uid(5));
select tests.eq((select count(*) from admin_listing_photo_reports()), 1, 'an admin sees it');
select admin_listing_photo_decide(pg_temp.lid('public'), true);
select tests.ok(pg_temp.by('public') = 'Added by @lp_1', 'and can bring it back, byline and all');
select tests.login(pg_temp.uid(1)); select add_listing_photo(pg_temp.lid('public'), pg_temp.f(), true);
select tests.ok(my_listing_photo(pg_temp.lid('public')) = 'waiting' and pg_temp.pic('public') = 'none', 'a doubtful one waits for an admin');
select tests.login(pg_temp.uid(5)); select admin_listing_photo_decide(pg_temp.lid('public'), true);
select tests.ok(pg_temp.pic('public') like 'community/%', 'and shows after a yes');

-- Places: named from today, and a changed username follows
select tests.as_owner();
select tests.activate_samples(3);
create temp table pl on commit drop as select id from places where status = 'active' and photo_path is null limit 1;
grant select on pl to authenticated, anon;
select tests.login(pg_temp.uid(1));
select add_place_photo((select id from pl), pg_temp.f());
select tests.ok((select credit from place_images where place_id = (select id from pl)) = 'Added by @lp_1', 'photos of places say it too');
select tests.throws($$select uploaded_by from place_images limit 1$$, 'the account itself still cannot be read', '42501');
select tests.as_owner();
update place_images set credit = 'Added by someone on Hangoutz', named = false where place_id = (select id from pl);
update profiles set username = 'lp_new' where id = pg_temp.uid(1);
select tests.ok(pg_temp.by('public') = 'Added by @lp_new', 'the byline follows a new username');
select tests.ok((select credit from place_images where place_id = (select id from pl)) = 'Added by someone on Hangoutz', 'older photos stay unnamed, as promised');
select tests.eq((select count(*) from photo_files_of(pg_temp.uid(1))), 3, 'every file is known when the account goes');
select tests.login(pg_temp.uid(1));
select tests.eq(jsonb_array_length(export_my_data() -> 'event_photos'), 2, 'and they are in the copy of your data');
select tests.ok(remove_listing_photo(pg_temp.lid('friends')) like 'community/%', 'you take yours down');
select tests.ok(pg_temp.pic('friends') = 'none', 'and it is gone');
select tests.as_owner();
delete from profiles where id = pg_temp.uid(1);
select tests.ok(not exists (select 1 from opportunities where image_credit = 'Added by @lp_new'), 'a deleted account leaves no photo and no name');

-- Writing to us
select tests.as_anon();
select send_contact_message('harm', 'Someone put up a photo of me without asking.', 'me@example.org', 'https://hangoutz.pages.dev/place/1');
select tests.throws($$select send_contact_message('harm', 'short', 'me@example.org')$$, 'it has to say something', '23514');
select tests.throws($$select send_contact_message('other', 'A message with no way to answer.', 'nobody')$$, 'and where to answer', '23514');
select tests.throws($$select * from contact_messages$$, 'nobody reads them', '42501');
select tests.login(pg_temp.uid(2));
select send_contact_message('privacy', 'What do you hold about me?', 'two@example.org');
select tests.eq((select count(*) from admin_contact_messages()), 0, 'not even signed in');
select tests.throws($$select admin_contact_done(gen_random_uuid())$$, 'or closes one', '42501');
select tests.login(pg_temp.uid(5));
select tests.ok((select array_agg(about) from admin_contact_messages()) = array['harm', 'privacy'], 'an admin reads them, harm first');
select admin_contact_done((select id from admin_contact_messages() limit 1));
select tests.eq((select count(*) from admin_contact_messages()), 1, 'and closes them');
rollback;

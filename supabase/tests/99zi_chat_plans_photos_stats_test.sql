-- Whole plans in chats and stories, photos from anyone, drawn faces, and the statistics link.
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
select tests.activate_samples(3);
create temp table u on commit drop as select n, tests.make_user('cp_' || n) as id from generate_series(1, 5) n;
create temp table made (tag text primary key, id uuid, code text) on commit drop;
grant select on u to authenticated, anon, service_role;
grant select, insert on made to authenticated;
create function pg_temp.uid(k int) returns uuid language sql as 'select id from u where n = k';
create function pg_temp.pid(t text) returns uuid language sql as 'select id from made where tag = t';
create function pg_temp.dm(a int, b int) returns uuid language sql security definer as
  $$select id from conversations where dm_key = least(pg_temp.uid(a)::text, pg_temp.uid(b)::text) || ':' || greatest(pg_temp.uid(a)::text, pg_temp.uid(b)::text)$$;
create function pg_temp.same(a text, b text, m text) returns text language sql as $$select tests.ok(a is not distinct from b, m)::text$$;
-- 1 is friends with 2, 3 and 4. 5 is a stranger. 3 has 1 on their own close list.
insert into friendships (requester_id, addressee_id, status)
  select pg_temp.uid(1), pg_temp.uid(k), 'accepted' from unnest(array[2, 3, 4]) k;
insert into close_friends (owner_id, friend_id) values (pg_temp.uid(1), pg_temp.uid(2)), (pg_temp.uid(3), pg_temp.uid(1));

-- Picked friends: a plan in each one's chat
select tests.login(pg_temp.uid(1));
insert into made select 'picked', id, share_code from send_plan_message('Prata after class', 'picked', now() + interval '3 hours',
  '{"name": "Al-Azhar", "address": "11 Cheong Chin Nam Road", "lat": 1.342, "lng": 103.776}'::jsonb, array[pg_temp.uid(2), pg_temp.uid(3)]);
select tests.login(pg_temp.uid(2));
select tests.eq((select count(*) from messages where plan_id = pg_temp.pid('picked')), 1, 'the friend finds it in their own chat, once');
select pg_temp.same((select stops -> 0 ->> 'name' from chat_plans(pg_temp.dm(1, 2))), 'Al-Azhar', 'whole, with its stops');
select pg_temp.same(((select audience from chat_plans(pg_temp.dm(1, 2))))::text, null, 'not who it was sent to');
select tests.eq((select count(*) from chat_plans(pg_temp.dm(1, 3))), 0, 'nor anything from someone else''s chat');
select tests.eq((select count(*) from plan_stories()), 0, 'and it is not a story as well');
select answer_chat_plan(pg_temp.dm(1, 2), pg_temp.pid('picked'), 'yes');
select pg_temp.same((select my_answer || in_count || can_open from chat_plans(pg_temp.dm(1, 2))), 'yes2true', 'one tap and they are in, and the plan opens');
select answer_chat_plan(pg_temp.dm(1, 2), pg_temp.pid('picked'), null);
select pg_temp.same(((select my_answer from chat_plans(pg_temp.dm(1, 2))))::text, null, 'one more takes it back');
select tests.throws(format('select answer_chat_plan(%L, %L, ''yes'')', pg_temp.dm(1, 3), pg_temp.pid('picked')), 'not through a chat they are not in', 'P0002');
select tests.login(pg_temp.uid(4));
select tests.throws(format('select answer_chat_plan(%L, %L, ''yes'')', pg_temp.dm(1, 2), pg_temp.pid('picked')), 'nor someone who was not asked', 'P0002');
select tests.throws($$select * from _plan_cards(array[gen_random_uuid()], auth.uid())$$, 'the helper is not for the API', '42501');

-- An existing plan into a chat
select tests.login(pg_temp.uid(1));
insert into made select 'full', id, share_code from create_timeline_plan('Saturday out', null, 2, null, '{}',
  '[{"starts_at": null, "location": {"name": "Gardens"}}, {"starts_at": null, "location": {"name": "Dinner"}}]'::jsonb, 'creator', 'scheduled', null);
select send_plan_to_chat(open_dm(pg_temp.uid(4)), pg_temp.pid('full'));
select tests.login(pg_temp.uid(5));
select tests.throws(format('select send_plan_to_chat(%L, %L)', pg_temp.dm(1, 4), pg_temp.pid('full')), 'strangers put nothing in a chat', '42501');
select tests.login(pg_temp.uid(4));
select pg_temp.same((select jsonb_array_length(stops) || title || budget_max from chat_plans(pg_temp.dm(1, 4))), '2Saturday out2', 'both stops and the budget');
select pg_temp.same(((select can_open from chat_plans(pg_temp.dm(1, 4))))::text, 'false', 'the full page opens once they are in');
select answer_chat_plan(pg_temp.dm(1, 4), pg_temp.pid('full'), 'yes');
select pg_temp.same(((select can_open from chat_plans(pg_temp.dm(1, 4))))::text, 'true', 'and now it does');
select tests.throws(format('insert into messages (conversation_id, sender_id, body, plan_id) values (%L, auth.uid(), ''x'', %L)', pg_temp.dm(1, 4), pg_temp.pid('picked')), 'nobody writes a plan into a chat by hand', '42501');
select block_user(pg_temp.uid(1));
select tests.eq((select count(*) from chat_plans(pg_temp.dm(1, 4))), 0, 'a block hides them');

-- Stories: whose ring is purple is the viewer's own business
select tests.login(pg_temp.uid(1));
insert into made select 'close', id, share_code from send_plan_message('Beach tonight', 'close');
insert into made select 'all', id, share_code from send_plan_message('Library later', 'friends');
select pg_temp.same(((select is_close from plan_stories() where plan_id = pg_temp.pid('close')))::text, 'true', 'your own close friends message has the close ring');
select pg_temp.same(((select is_close from plan_stories() where plan_id = pg_temp.pid('all')))::text, 'false', 'your message to everyone does not');
select tests.login(pg_temp.uid(2));
select tests.eq((select count(*) from plan_stories()), 2, 'both reach a close friend');
select pg_temp.same(((select bool_or(is_close) from plan_stories()))::text, 'false', 'and nothing says they are on that list');
select tests.login(pg_temp.uid(3));
select pg_temp.same(((select is_close from plan_stories()))::text, 'true', 'a friend on your own list has the close ring');
select tests.login(pg_temp.uid(5));
select tests.eq((select count(*) from plan_stories()), 0, 'a stranger sees no stories');
select tests.as_anon();
select tests.throws('select * from plan_stories()', 'nor a visitor', '42501');

-- Drawn faces
select tests.login(pg_temp.uid(1));
update profiles set avatar_url = 'face:2-5-1-0-3-2-4-11' where id = auth.uid();
select pg_temp.same((select avatar_url from profiles where id = auth.uid()), 'face:2-5-1-0-3-2-4-11', 'a drawn face is saved');
select tests.throws($$update profiles set avatar_url = 'face:<svg>' where id = auth.uid()$$, 'only as numbers', '23514');
select tests.throws($$update profiles set avatar_url = 'https://example.com/a.png' where id = auth.uid()$$, 'and still no outside pictures', '23514');

-- Photos from anyone
select tests.as_owner();
create temp table pl on commit drop as select id from places where status = 'active' and photo_path is null limit 1;
create temp table ph (tag text, id uuid) on commit drop;
grant select on pl to authenticated, anon; grant select, insert on ph to authenticated, anon;
select tests.as_anon();
select tests.throws($$select add_place_photo((select id from pl), 'community/' || gen_random_uuid() || '.jpg')$$, 'you sign in to add one', '42501');
select tests.login(pg_temp.uid(1));
select tests.throws($$select add_place_photo((select id from pl), '../secrets.jpg')$$, 'only an uploaded file', '22023');
insert into ph select 'a', add_place_photo((select id from pl), 'community/' || gen_random_uuid() || '.jpg');
insert into ph select 'doubt', add_place_photo((select id from pl), 'community/' || gen_random_uuid() || '.jpg', true);
select tests.eq((select count(*) from my_place_photos((select id from pl))), 2, 'you know which are yours');
select tests.as_anon();
select tests.eq((select count(id) from place_images where place_id = (select id from pl)), 1, 'everyone sees it at once, but not the doubtful one');
select pg_temp.same(((select photo_path like 'community/%' from places where id = (select id from pl)))::text, 'true', 'and it is the place''s picture when there was none');
select tests.throws($$select uploaded_by from place_images limit 1$$, 'nobody can read who added it', '42501');
select tests.login(pg_temp.uid(2));
select tests.throws($$select remove_place_photo((select id from ph where tag = 'a'))$$, 'only the person who added it removes it', 'P0002');
select tests.throws($$insert into place_images (place_id, storage_path) values ((select id from pl), 'community/x.jpg')$$, 'no writing past the functions', '42501');
select report_place_photo((select id from ph where tag = 'a'), 'wrong');
select tests.eq((select count(id) from place_images where place_id = (select id from pl)), 1, 'one "wrong place" is not enough to hide it');
select tests.login(pg_temp.uid(3));
select report_place_photo((select id from ph where tag = 'a'), 'wrong');
select tests.eq((select count(id) from place_images where place_id = (select id from pl)), 0, 'two are');
select pg_temp.same(((select photo_path from places where id = (select id from pl)))::text, null, 'and the place has no picture again');
select tests.eq((select count(*) from admin_photo_reports()), 0, 'only admins read the queue');
select tests.throws($$select admin_photo_decide((select id from ph where tag = 'a'), true)$$, 'or decide', '42501');
select tests.as_owner();
insert into admins (user_id) values (pg_temp.uid(4));
select tests.login(pg_temp.uid(4));
select tests.eq((select count(*) from admin_photo_reports()), 2, 'an admin sees both');
select admin_photo_decide((select id from ph where tag = 'a'), true);
select admin_photo_decide((select id from ph where tag = 'doubt'), false);
select tests.eq((select count(id) from place_images where place_id = (select id from pl)), 1, 'kept ones come back');
select report_place_photo((select id from ph where tag = 'a'), 'sexual');
select tests.eq((select count(id) from place_images where place_id = (select id from pl)), 1, 'and a report cannot take down what an admin checked');
select tests.login(pg_temp.uid(1));
insert into ph select 'b', add_place_photo((select id from pl), 'community/' || gen_random_uuid() || '.jpg');
select tests.login(pg_temp.uid(2));
select report_place_photo((select id from ph where tag = 'b'), 'sexual');
select tests.eq((select count(id) from place_images where id = (select id from ph where tag = 'b')), 0, 'the worst kind goes at the first report');
select tests.login(pg_temp.uid(1));
select tests.ok((export_my_data() -> 'place_photos' -> 0 ->> 'file') like 'community/%', 'your photos are in the copy of your data');
select tests.ok(remove_place_photo((select id from ph where tag = 'a')) like 'community/%', 'and you can take yours down');

-- Statistics
select tests.as_anon();
select tests.throws($$select app_stats()$$, 'no key, no numbers', '42501');
select tests.throws($$select app_stats('guess')$$, 'nor a guess', '42501');
select tests.throws($$select * from stats_links$$, 'the keys are not readable', '42501');
select tests.as_owner();
insert into stats_links values (encode(sha256('test-key'), 'hex'));
select tests.as_anon();
select tests.ok((app_stats('test-key') ->> 'accounts')::int >= 5, 'the link gives totals');
select tests.eq(jsonb_array_length(app_stats('test-key') -> 'days'), 30, 'and thirty days');
select tests.ok(app_stats('test-key')::text not like '%cp_1%', 'and no names');

-- The daily limit is out of the way of testing
select tests.login(pg_temp.uid(1));
do $$ begin for i in 1..30 loop perform record_ai_plan_run('full', repeat('a', 64), 'ranker'); end loop; end $$;
select tests.ok(true, 'thirty plans in a day go through');
rollback;

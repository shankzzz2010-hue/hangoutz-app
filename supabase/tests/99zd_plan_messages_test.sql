-- v4 release 5: close friends, plan messages, "I'm in", and the chat for people who said yes.
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
select tests.activate_samples(3);
create temp table u on commit drop as select n, tests.make_user('pm_' || n) as id from generate_series(1, 7) n;
create temp table made (tag text primary key, id uuid, code text) on commit drop;
grant select on u to authenticated, anon, service_role;
grant select, insert on made to authenticated;
create function pg_temp.uid(k int) returns uuid language sql as 'select id from u where n = k';
create function pg_temp.pid(t text) returns uuid language sql as 'select id from made where tag = t';
-- 1 is friends with 2, 3, 4 and 5. 6 is a stranger. 7 asked 1 to be friends and is waiting.
insert into friendships (requester_id, addressee_id, status)
  select a.id, b.id, case when a.n = 7 then 'pending' else 'accepted' end from u a, u b
  where (a.n, b.n) in ((1, 2), (1, 3), (4, 1), (1, 5), (7, 1));

-- Close friends: a private list
select tests.as_anon();
select tests.throws('select * from close_friends', 'visitors read no list', '42501');
select tests.login(pg_temp.uid(1));
insert into close_friends (friend_id) values (pg_temp.uid(2)), (pg_temp.uid(4));
select tests.eq((select count(*) from close_friends), 2, 'you read your own list');
select tests.throws($$insert into close_friends (friend_id) values (pg_temp.uid(6))$$, 'a stranger cannot be added', '42501');
select tests.throws($$insert into close_friends (friend_id) values (pg_temp.uid(7))$$, 'nor someone still waiting', '42501');
select tests.throws($$insert into close_friends (owner_id, friend_id) values (pg_temp.uid(2), pg_temp.uid(1))$$, 'nobody writes someone else''s list', '42501');
select tests.throws($$update close_friends set friend_id = pg_temp.uid(3)$$, 'or edits it', '42501');
select tests.login(pg_temp.uid(2));
select tests.eq((select count(*) from close_friends), 0, 'someone on the list cannot see that they are');
select tests.ok(export_my_data()::text not like '%pm_1%' or export_my_data() -> 'close_friends' = '[]'::jsonb, 'their own data copy does not say so');
delete from close_friends;
select tests.as_owner();
insert into admins (user_id) values (pg_temp.uid(6));
select tests.eq((select count(*) from close_friends), 2, 'or take themselves off by guessing');
select tests.login(pg_temp.uid(6));
select tests.eq((select count(*) from close_friends), 0, 'an admin cannot read it either');

-- Nobody reads messages or who they went to except through the functions
select tests.throws('select * from plan_messages', 'the messages are not a table to read', '42501');
select tests.throws('select * from plan_message_people', 'nor who was picked', '42501');
select tests.throws($$select _message_is_for(gen_random_uuid(), auth.uid())$$, 'nor the helper', '42501');
select tests.throws($$select _in_plan_chat(gen_random_uuid(), auth.uid())$$, 'nor this one', '42501');

-- To close friends
select tests.login(pg_temp.uid(1));
insert into made select 'close', * from send_plan_message('  Anyone free to go   Mac''s tonight? ', 'close', now() + interval '3 hours');
select tests.ok((select body = 'Anyone free to go Mac''s tonight?' and audience = 'close' and open and place_name = 'Place to be decided'
  and in_count = 1 from plan_messages_for_me()), 'the sender sees it, and who it went to');
select tests.ok((select title = 'Anyone free to go Mac''s tonight?' and visibility = 'private' from plans where id = pg_temp.pid('close')), 'the message is the plan''s text and it is private');
select tests.login(pg_temp.uid(2));
select tests.ok((select body like 'Anyone free%' and sender_name is not null and audience is null and my_answer is null
  from plan_messages_for_me()), 'a close friend sees the message, not that it was for close friends');
select tests.eq((select count(*) from plans), 0, 'the plan itself is not theirs yet');
select tests.login(pg_temp.uid(3));
select tests.eq((select count(*) from plan_messages_for_me()), 0, 'a friend off the list sees nothing');
select tests.throws($$select answer_plan_message(pg_temp.pid('close'), 'yes')$$, 'and cannot answer it', 'P0002');
select tests.login(pg_temp.uid(6));
select tests.eq((select count(*) from plan_messages_for_me()), 0, 'a stranger sees nothing');
select tests.throws($$select answer_plan_message(pg_temp.pid('close'), 'yes')$$, 'or answers', 'P0002');
select tests.as_anon();
select tests.throws('select * from plan_messages_for_me()', 'visitors have no strip', '42501');

-- One tap says yes, tap again to undo
select tests.login(pg_temp.uid(2));
select tests.throws($$select open_plan_chat(pg_temp.pid('close'))$$, 'no chat before saying yes', '42501');
select answer_plan_message(pg_temp.pid('close'), 'yes');
select tests.ok((select my_answer = 'yes' and in_count = 2 from plan_messages_for_me()), 'I''m in');
select tests.eq((select count(*) from plans), 1, 'now they have the plan');
select tests.ok((select count(*) = 2 from plan_people(pg_temp.pid('close'))), 'and are one of its people');
insert into messages (conversation_id, sender_id, body) values (open_plan_chat(pg_temp.pid('close')), auth.uid(), 'On my way');
select tests.ok((select kind = 'plan' and title like 'Anyone free%' and plan_id = pg_temp.pid('close') from list_conversations()), 'and its chat');
select tests.throws($$insert into messages (conversation_id, sender_id, body, plan_id)
  values (open_plan_chat(pg_temp.pid('close')), auth.uid(), 'x', pg_temp.pid('close'))$$, 'nobody attaches a plan to a message by hand', '42501');
select tests.ok((select display_name is not null from chat_people(open_plan_chat(pg_temp.pid('close')))), 'the chat knows who wrote');
select tests.login(pg_temp.uid(4));
select tests.eq((select count(*) from chat_people((select id from conversations limit 1))), 0, 'nobody outside does');
select tests.eq((select count(*) from list_conversations()), 0, 'someone asked who has not said yes is not in the chat');
select tests.eq((select count(*) from messages), 0, 'and reads none of it');
select tests.login(pg_temp.uid(2));
select answer_plan_message(pg_temp.pid('close'), null);
select tests.ok((select my_answer is null and in_count = 1 from plan_messages_for_me()), 'tapping again undoes it');
select tests.eq((select count(*) from plans) + (select count(*) from messages), 0, 'and takes them out of the plan and chat');
select answer_plan_message(pg_temp.pid('close'), 'yes');

-- Holding the link does not open the chat
select tests.login(pg_temp.uid(6));
select respond_to_plan((select code from made where tag = 'close'), 'yes');
select tests.throws($$select open_plan_chat(pg_temp.pid('close'))$$, 'a stranger with the link is not in the chat', '42501');
select tests.eq((select count(*) from messages), 0, 'and reads nothing');

-- Suggest a change first
select tests.login(pg_temp.uid(4));
select answer_plan_message(pg_temp.pid('close'), 'maybe');
select tests.ok((select suggest_plan_change = 'open' from suggest_plan_change((select code from made where tag = 'close'), 'edit',
  (select stop_id from plan_messages_for_me()), jsonb_build_object('starts_at', now() + interval '5 hours'), 'After work?')),
  'someone asked can suggest a time');
select tests.throws($$select answer_plan_message(pg_temp.pid('close'), 'no')$$, 'there is no public no', '22023');

-- To all friends, never the public
select tests.login(pg_temp.uid(1));
insert into made select 'all', * from send_plan_message('Badminton this weekend?', 'friends');
select tests.login(pg_temp.uid(3));
select tests.eq((select count(*) from plan_messages_for_me()), 1, 'every friend sees it');
select tests.login(pg_temp.uid(7));
select tests.eq((select count(*) from plan_messages_for_me()), 0, 'someone still waiting does not');
select tests.eq((select count(*) from friends_plans()), 0, 'nor through friends'' plans');

-- To a few, one by one
select tests.login(pg_temp.uid(1));
insert into made select 'few', * from send_plan_message('Study at the library?', 'picked', null, '{"name": "Library", "lat": 1.3, "lng": 103.8}', array[pg_temp.uid(3), pg_temp.uid(5), pg_temp.uid(5)]);
select tests.throws($$select send_plan_message('Hi', 'picked', null, null, array[pg_temp.uid(6)])$$, 'only friends', '42501');
select tests.throws($$select send_plan_message('Hi', 'picked')$$, 'at least one', '22023');
select tests.login(pg_temp.uid(3));
select tests.ok((select place_name = 'Library' and lat = 1.3 from plan_messages_for_me() where plan_id = pg_temp.pid('few')), 'someone picked sees it');
select tests.eq((select count(*) from plan_people(pg_temp.pid('few'))), 0, 'and not who else was asked');
select tests.login(pg_temp.uid(2));
select tests.eq((select count(*) from plan_messages_for_me() where plan_id = pg_temp.pid('few')), 0, 'someone not picked does not');

-- To a group: into its chat, with the plan inside
select tests.login(pg_temp.uid(1));
create temp table g on commit drop as select gen_random_uuid() as id;
grant select on g to authenticated;
insert into groups (id, owner_id, name) select id, auth.uid(), 'Makan' from g;
insert into group_members (group_id, user_id) select id, pg_temp.uid(2) from g union all select id, pg_temp.uid(3) from g;
insert into made select 'group', x.* from g, send_plan_message('Prata after class?', 'group', now() + interval '1 day', null, '{}', g.id) x;
select tests.login(pg_temp.uid(3));
select tests.ok((select body = 'Prata after class?' and plan_id = pg_temp.pid('group') from messages where plan_id = pg_temp.pid('group')), 'the group chat has the message and the plan');
select tests.eq((select count(*) from plan_messages_for_me() where plan_id = pg_temp.pid('group')), 0, 'it is not on the strip');
select tests.eq((select count(*) from plan_messages_for_me((select id from g))), 1, 'the chat can draw it');
select answer_plan_message(pg_temp.pid('group'), 'yes');
select tests.ok(open_plan_chat(pg_temp.pid('group')) = (select conversation_id from messages where plan_id = pg_temp.pid('group')), 'its chat is the group''s');
select answer_plan_message(pg_temp.pid('group'), null);
select tests.eq((select count(*) from plans where id = pg_temp.pid('group')), 1, 'undoing keeps a member''s plan');
select tests.login(pg_temp.uid(4));
select tests.eq((select count(*) from plan_messages_for_me((select id from g))), 0, 'someone outside the group sees nothing');
select tests.throws($$select send_plan_message('Hi', 'group', null, null, '{}', (select id from g))$$, 'or posts into it', '42501');

-- What it refuses
select tests.login(pg_temp.uid(3));
select tests.throws($$select send_plan_message('Anyone?', 'close')$$, 'an empty list asks nobody', '22023');
select tests.throws($$select send_plan_message('   ', 'friends')$$, 'a message needs words', '22023');
select tests.throws($$select send_plan_message(repeat('a ', 120), 'friends')$$, 'up to 200 characters', '22023');
select tests.throws($$select send_plan_message('Anyone?', 'public')$$, 'there is no public', '22023');
select tests.throws($$select send_plan_message('Anyone?', 'friends', now() - interval '1 hour')$$, 'not in the past', '22023');
select tests.throws($$select send_plan_message('fuck this', 'friends')$$, 'the profanity filter reads it');
insert into made select 'long', * from send_plan_message(repeat('go ', 40) || 'end', 'friends');
select tests.ok((select char_length(title) <= 60 and title like '%…' from plans where id = pg_temp.pid('long')), 'a long message is shortened for the title');
select tests.ok((select body like '%end' from plan_messages_for_me() where plan_id = pg_temp.pid('long')), 'and kept whole on the bubble');

-- It goes away by itself
select tests.as_owner();
update plan_messages set created_at = now() - interval '25 hours' where plan_id = pg_temp.pid('all');
update plan_stops set starts_at = now() - interval '1 minute' where plan_id = pg_temp.pid('close');
select _sync_plan_start(pg_temp.pid('close'));
select tests.login(pg_temp.uid(2));
select tests.eq((select count(*) from plan_messages_for_me()), 0, 'gone once it starts, or after a day with no time');
select tests.throws($$select answer_plan_message(pg_temp.pid('all'), 'yes')$$, 'and too late to answer', '22023');
select tests.eq((select count(*) from list_conversations() where kind = 'plan'), 1, 'people who said yes keep the chat');

-- Ending a friendship takes people off the list, out of the chat and off the strip
select remove_friend(pg_temp.uid(1));
select tests.eq((select count(*) from list_conversations() where kind = 'plan'), 0, 'unfriended: no chat');
select tests.login(pg_temp.uid(1));
select tests.eq((select count(*) from close_friends), 1, 'and off the close friends list');
select block_user(pg_temp.uid(4));
select tests.eq((select count(*) from close_friends), 0, 'blocking does the same');
select tests.login(pg_temp.uid(3));
select tests.ok((select count(*) = 2 from plan_messages_for_me()), 'others are unaffected');

-- Your copy
select tests.login(pg_temp.uid(1));
select tests.ok(jsonb_array_length(export_my_data() -> 'plan_messages') = 4 and export_my_data() ? 'plan_drafts', 'the data copy has your messages and everything before');
rollback;

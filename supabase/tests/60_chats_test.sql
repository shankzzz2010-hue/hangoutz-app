begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('aisha') as aisha,
  tests.make_user('ben') as ben,
  tests.make_user('chloe') as chloe,
  tests.make_user('dan') as dan;
grant select on u to authenticated;
insert into friendships values ((select aisha from u), (select ben from u), 'accepted');
insert into friendships values ((select aisha from u), (select dan from u), 'accepted');
insert into groups (id, owner_id, name) values
  ('00000000-0000-4000-9000-000000000001', (select aisha from u), 'Supper crew');
insert into group_members values
  ('00000000-0000-4000-9000-000000000001', (select ben from u));
create temp table c (dm uuid, grp uuid) on commit drop;
grant all on c to authenticated;

-- DMs ------------------------------------------------------------------------------------------
select tests.login((select aisha from u));
insert into c (dm) select open_dm((select ben from u));
select tests.ok((select open_dm((select ben from u))) = (select dm from c),
  'opening a DM twice returns the same conversation');
select tests.throws(format('select open_dm(%L)', (select chloe from u)),
  'cannot DM someone who is not a friend', '42501');
insert into messages (conversation_id, sender_id, body) values ((select dm from c), (select aisha from u), '  hello ben  ');
select tests.ok((select body from messages limit 1) = 'hello ben', 'message text is trimmed');
select tests.throws(format('insert into messages (conversation_id, sender_id, body) values (%L, %L, %L)',
  (select dm from c), (select ben from u), 'pretending'), 'cannot send as someone else', '42501');
select tests.throws(format('insert into messages (conversation_id, sender_id, body) values (%L, %L, %L)',
  (select dm from c), (select aisha from u), '   '), 'empty messages are refused');

select tests.login((select ben from u));
select tests.eq((select count(*) from messages), 1, 'the friend reads the DM');
select tests.eq((select unread from list_conversations() where id = (select dm from c)), 1,
  'one unread message');
select mark_conversation_read((select dm from c));
select tests.eq((select unread from list_conversations() where id = (select dm from c)), 0,
  'marking read clears the badge');
select tests.ok((select title from list_conversations() where id = (select dm from c)) = 'Aisha',
  'a DM is titled with the other person');

select tests.login((select chloe from u));
select tests.eq((select count(*) from messages), 0, 'outsiders read nothing');
select tests.eq((select count(*) from conversations), 0, 'outsiders see no conversations');
select tests.throws(format('insert into messages (conversation_id, sender_id, body) values (%L, %L, %L)',
  (select dm from c), (select chloe from u), 'hi'), 'outsiders cannot post', '42501');

select tests.login((select dan from u));
select tests.eq((select count(*) from messages), 0, 'another friend of the sender reads nothing');

-- Reports and unsend ---------------------------------------------------------------------------
select tests.login((select ben from u));
select report_message((select id from messages limit 1), 'spam');
select tests.login((select aisha from u));
select tests.throws(format('select report_message(%L, %L)', (select id from messages limit 1), 'spam'),
  'you cannot report your own message', '22023');
delete from messages where sender_id = (select aisha from u);
select tests.eq((select count(*) from messages), 0, 'senders can unsend');
select tests.as_owner();
select tests.eq((select count(*) from message_reports where body_copy = 'hello ben'), 1,
  'a report keeps a copy of the text for review');

-- Moderation: admins act on a report without being able to read chats -----------------------
select tests.login((select aisha from u));
insert into messages (conversation_id, sender_id, body) values ((select dm from c), (select aisha from u), 'rude words');
select tests.login((select ben from u));
select report_message((select id from messages where body = 'rude words'), 'harassment');
select tests.as_owner();
insert into admins values ((select dan from u));
select tests.login((select dan from u));
select tests.eq((select count(*) from messages), 0, 'admins cannot read chats');
select tests.eq((select count(*) from message_reports where body_copy = 'rude words'), 1,
  'admins see the reported copy');
select admin_remove_reported_message((select id from message_reports where body_copy = 'rude words'));
select tests.login((select ben from u));
select tests.eq((select count(*) from messages where body = 'rude words'), 0,
  'removing a reported message deletes it for everyone');
select tests.throws(format('select admin_remove_reported_message(%L)', gen_random_uuid()),
  'only admins can remove reported messages', '42501');
select tests.as_owner();
delete from admins where user_id = (select dan from u);
select tests.ok((select resolved from message_reports where body_copy = 'rude words'),
  'and resolves the report');

-- Unfriending or blocking ends the DM ----------------------------------------------------------
select tests.login((select aisha from u));
insert into messages (conversation_id, sender_id, body) values ((select dm from c), (select aisha from u), 'still there?');
select tests.as_owner();
update friendships set status = 'blocked' where requester_id = (select aisha from u) and addressee_id = (select ben from u);
select tests.login((select ben from u));
select tests.eq((select count(*) from messages), 0, 'after a block the DM is unreadable');
select tests.throws(format('insert into messages (conversation_id, sender_id, body) values (%L, %L, %L)',
  (select dm from c), (select ben from u), 'hey'), 'and nobody can post to it', '42501');

-- Group chats ----------------------------------------------------------------------------------
select tests.login((select ben from u));
insert into c (grp) select open_group_chat('00000000-0000-4000-9000-000000000001');
insert into messages (conversation_id, sender_id, body)
  values ((select grp from c where grp is not null), (select ben from u), 'supper tonight?');
select tests.login((select aisha from u));
select tests.eq((select count(*) from messages where conversation_id = (select grp from c where grp is not null)), 1,
  'the group owner reads the group chat');
select tests.login((select dan from u));
select tests.throws('select open_group_chat(''00000000-0000-4000-9000-000000000001'')',
  'non-members cannot open a group chat', '42501');
select tests.eq((select count(*) from messages), 0, 'non-members read nothing');
select tests.login((select ben from u));
delete from group_members where user_id = (select ben from u);
select tests.eq((select count(*) from messages), 0, 'leaving the group leaves the chat');

-- Retention and account deletion ---------------------------------------------------------------
select tests.as_owner();
update messages set created_at = now() - interval '91 days';
select tests.eq((select purge_old_messages()), 2, 'messages older than 90 days are purged');
select tests.eq((select count(*) from messages), 0, 'nothing old is left');
insert into messages (conversation_id, sender_id, body)
  values ((select grp from c where grp is not null), (select aisha from u), 'bye');
delete from auth.users where id = (select aisha from u);
select tests.eq((select count(*) from messages), 0, 'deleting an account deletes its messages');

rollback;

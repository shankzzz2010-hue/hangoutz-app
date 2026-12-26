begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('aisha') as aisha,
  tests.make_user('ben') as ben,
  tests.make_user('chloe') as chloe,
  tests.make_user('dan') as dan;
grant select on u to authenticated, anon;

-- Profiles ------------------------------------------------------------------------------------
select tests.login((select aisha from u));
select tests.eq((select count(*) from profiles where id = (select aisha from u)), 1,
  'you can read your own profile');
select tests.eq((select count(*) from profiles where id = (select chloe from u)), 0,
  'a stranger''s profile is not readable (no browsing strangers)');
select tests.eq((select count(*) from search_profiles('chloe')), 1,
  'exact username search finds a stranger');
select tests.eq((select count(*) from search_profiles('chlo')), 0,
  'partial usernames find nobody (no stranger discovery)');
select tests.eq((select count(*) from search_profiles('aisha')), 0,
  'search never returns yourself');
select tests.throws(
  format('insert into profiles (id, username, display_name, age_confirmed_at) values (%L, ''fake'', ''Fake'', now())',
         (select ben from u)),
  'you cannot create a profile for someone else', '42501');
select tests.throws('update profiles set username = ''renamed'' where id = auth.uid()',
  'usernames cannot be changed after sign-up', '42501');
update profiles set display_name = 'Aisha R' where id = (select aisha from u);
select tests.eq((select count(*) from profiles where display_name = 'Aisha R'), 1,
  'you can change your display name');
update profiles set display_name = 'Hacked' where id = (select ben from u);
select tests.as_owner();
select tests.eq((select count(*) from profiles where display_name = 'Hacked'), 0,
  'you cannot change someone else''s profile');

select tests.login((select aisha from u));
select tests.ok(username_available('newname'), 'a free username is available');
select tests.ok(not username_available('ben'), 'a taken username is not available');
select tests.ok(not username_available('Bad Name'), 'an invalid username is not available');

-- Friend requests -----------------------------------------------------------------------------
select tests.eq((select count(*) from search_profiles('ben') where relation = 'none'), 1,
  'before a request the relation is none');
select tests.ok(send_friend_request((select ben from u)) = 'requested', 'aisha asks ben');
select tests.eq((select count(*) from profiles where id = (select ben from u)), 0,
  'a pending request does not open the other profile (interests, settings)');
select tests.eq((select count(*) from request_people() where username = 'ben'), 1,
  'the sender sees username, name and picture while it waits');
select tests.throws(
  format('insert into friendships values (%L, %L, ''accepted'')', (select chloe from u), (select aisha from u)),
  'you cannot insert a friendship on someone else''s behalf', '42501');

-- The requester cannot accept their own request.
update friendships set status = 'accepted'
  where requester_id = (select aisha from u) and addressee_id = (select ben from u);
select tests.ok(not are_friends((select aisha from u), (select ben from u)),
  'the requester cannot accept their own request');

select tests.login((select ben from u));
select tests.eq((select count(*) from search_profiles('aisha') where relation = 'incoming'), 1,
  'ben sees an incoming request');
select tests.eq((select count(*) from profiles where id = (select aisha from u)), 0,
  'nor does it open the sender''s profile to the person asked');
select tests.eq((select count(*) from request_people() where username = 'aisha'), 1,
  'the person asked sees who is asking');
select respond_friend_request((select aisha from u), true);
select tests.ok(are_friends((select aisha from u), (select ben from u)), 'ben accepts: friends');
select tests.eq((select count(*) from profiles where id = (select aisha from u)), 1,
  'accepting opens the profile');
select tests.eq((select count(*) from request_people()), 0, 'and the request list is empty');

-- Mutual requests become a friendship automatically.
select tests.login((select chloe from u));
select send_friend_request((select dan from u));
select tests.login((select dan from u));
select tests.ok(send_friend_request((select chloe from u)) = 'friends',
  'asking someone who already asked you accepts their request');

-- Blocking ------------------------------------------------------------------------------------
select tests.login((select aisha from u));
select block_user((select ben from u));
select tests.ok(not are_friends((select aisha from u), (select ben from u)),
  'blocking ends the friendship');

select tests.login((select ben from u));
select tests.eq((select count(*) from search_profiles('aisha')), 0,
  'a blocked user cannot find you by username');
select tests.eq((select count(*) from profiles where id = (select aisha from u)), 0,
  'a blocked user cannot read your profile');
select tests.throws(format('select send_friend_request(%L)', (select aisha from u)),
  'a blocked user cannot send you a request');
select tests.throws(
  format('insert into friendships values (%L, %L, ''pending'')', (select ben from u), (select aisha from u)),
  'a blocked user cannot insert a request directly either', '42501');
delete from friendships where requester_id = (select aisha from u);
select tests.as_owner();
select tests.ok(is_blocked_between((select aisha from u), (select ben from u)),
  'only the blocker can lift a block');

select tests.login((select aisha from u));
select tests.eq((select count(*) from list_blocked()), 1, 'you can see who you blocked');
select unblock_user((select ben from u));
select tests.ok(not is_blocked_between((select aisha from u), (select ben from u)),
  'the blocker can unblock');

-- Anonymous visitors --------------------------------------------------------------------------
select tests.as_anon();
select tests.eq((select count(*) from profiles), 0, 'anon cannot read profiles');
select tests.eq((select count(*) from friendships), 0, 'anon cannot read friendships');
select tests.throws('select search_profiles(''aisha'')', 'anon cannot search users', '42501');
select tests.throws('select * from request_people()', 'anon cannot list requests', '42501');

rollback;

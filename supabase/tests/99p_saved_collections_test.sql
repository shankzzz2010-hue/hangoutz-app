-- Saved places and collections (migration 20261223000001): who sees whose saved places, and who
-- may read, change and share collections.
begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('sc_aisha') as aisha,
  tests.make_user('sc_ben') as ben,
  tests.make_user('sc_chloe') as chloe,
  tests.make_user('sc_dan') as dan;
grant select on u to authenticated, anon;
-- Aisha is friends with Ben and Dan; Chloe is a stranger to everyone.
insert into friendships (requester_id, addressee_id, status) values
  ((select aisha from u), (select ben from u), 'accepted'),
  ((select aisha from u), (select dan from u), 'accepted'),
  ((select ben from u), (select dan from u), 'accepted');
insert into places (id, name, slug, category, description, address, area, region, lat, lng, price_band, status)
values
  ('00000000-0000-4000-8000-0000000c0001', 'Saved One', 'sc-saved-one', 'outdoor', 'Test.', '1 Test Road', 'Queenstown', 'central', 1.29, 103.80, 0, 'active'),
  ('00000000-0000-4000-8000-0000000c0002', 'Saved Two', 'sc-saved-two', 'outdoor', 'Test.', '2 Test Road', 'Queenstown', 'central', 1.29, 103.81, 0, 'active');
insert into hearts (user_id, place_id) values
  ((select aisha from u), '00000000-0000-4000-8000-0000000c0001'),
  ((select ben from u), '00000000-0000-4000-8000-0000000c0001'),
  ((select dan from u), '00000000-0000-4000-8000-0000000c0001'),
  ((select ben from u), '00000000-0000-4000-8000-0000000c0002');

-- Shared discovery ------------------------------------------------------------------------------
select tests.login((select aisha from u));
select tests.ok(
  (select friend_count = 2 and mine from shared_saved_places() where place_id = '00000000-0000-4000-8000-0000000c0001'),
  'a place you and two friends saved shows both friends, marked as yours too');
select tests.ok(
  (select place_id from shared_saved_places() limit 1) = '00000000-0000-4000-8000-0000000c0001',
  'places you share with friends come first');
select tests.ok(
  (select in_common = 1 and saved = 2 from friend_saved_counts() where user_id = (select ben from u)),
  'friend counts: Ben saved 2, 1 in common with you');
select tests.throws('insert into hearts (user_id, place_id) values ((select aisha from u), ''00000000-0000-4000-8000-0000000c0001'')',
  'the same place cannot be saved twice', '23505');

-- Selected friends: Ben shares with Dan only.
select tests.login((select ben from u));
update profiles set hearts_visibility = 'selected' where id = (select ben from u);
insert into hearts_audience (owner_id, friend_id) values ((select ben from u), (select dan from u));
select tests.throws(
  format('insert into hearts_audience (owner_id, friend_id) values (%L, %L)', (select ben from u), (select chloe from u)),
  'you can only pick friends', '42501');
select tests.login((select aisha from u));
select tests.ok((select count(*) from hearts where user_id = (select ben from u)) = 0,
  'a friend not picked sees none of your saved places');
select tests.ok((select friend_count = 1 from shared_saved_places() where place_id = '00000000-0000-4000-8000-0000000c0001'),
  'and they do not count in shared places either');
select tests.login((select dan from u));
select tests.ok((select count(*) from hearts where user_id = (select ben from u)) = 2,
  'a picked friend sees them');
select tests.ok((select count(*) from hearts_audience) = 0, 'nobody else can read who was picked');
select tests.login((select chloe from u));
select tests.ok((select count(*) from shared_saved_places()) = 0, 'a stranger sees no saved places');
select tests.as_anon();
select tests.throws('select * from shared_saved_places()', 'signed-out visitors cannot ask', '42501');

-- Collections -----------------------------------------------------------------------------------
select tests.login((select aisha from u));
create temp table c on commit drop as
  with x as (insert into collections (name, description, visibility)
             values ('  Weekend adventures ', 'Places to try', 'private') returning id, name, owner_id)
  select * from x;
grant select on c to authenticated;
select tests.ok((select name = 'Weekend adventures' and owner_id = (select aisha from u) from c),
  'you can make a collection and read it straight back (trimmed, yours)');
insert into collection_places (collection_id, place_id)
  values ((select id from c), '00000000-0000-4000-8000-0000000c0001');
select tests.throws(
  format('insert into collection_places (collection_id, place_id) values (%L, %L)', (select id from c), '00000000-0000-4000-8000-0000000c0001'),
  'a place is in a collection once', '23505');

select tests.login((select ben from u));
select tests.ok((select count(*) from collections where id = (select id from c)) = 0,
  'a private collection is invisible to friends');

select tests.login((select aisha from u));
update collections set visibility = 'friends' where id = (select id from c);
select tests.login((select ben from u));
select tests.ok((select count(*) from collection_places where collection_id = (select id from c)) = 1,
  'a friends collection: friends see its places');
select tests.throws(
  format('insert into collection_places (collection_id, place_id) values (%L, %L)', (select id from c), '00000000-0000-4000-8000-0000000c0002'),
  'a friend who is not an editor cannot add places', '42501');
update collections set name = 'hijacked' where id = (select id from c);
select tests.ok((select name from collections where id = (select id from c)) = 'Weekend adventures',
  'and cannot rename it');

select tests.login((select chloe from u));
select tests.ok((select count(*) from collections where id = (select id from c)) = 0,
  'a stranger never sees a friends collection');

-- Selected friends with edit rights.
select tests.login((select aisha from u));
update collections set visibility = 'selected' where id = (select id from c);
insert into collection_members (collection_id, user_id, permission)
  values ((select id from c), (select dan from u), 'edit');
select tests.throws(
  format('insert into collection_members (collection_id, user_id) values (%L, %L)', (select id from c), (select chloe from u)),
  'you can only share a collection with friends', '42501');
select tests.login((select ben from u));
select tests.ok((select count(*) from collections where id = (select id from c)) = 0,
  'a selected-friends collection is hidden from friends not picked');
select tests.throws(
  format('insert into collection_members (collection_id, user_id) values (%L, %L)', (select id from c), (select ben from u)),
  'you cannot add yourself to someone else''s collection', '42501');
select tests.login((select dan from u));
insert into collection_places (collection_id, place_id)
  values ((select id from c), '00000000-0000-4000-8000-0000000c0002');
select tests.ok((select count(*) from collection_places where collection_id = (select id from c)) = 2,
  'an editor can add places');
select tests.throws(
  format('insert into collection_members (collection_id, user_id) values (%L, %L)', (select id from c), (select ben from u)),
  'an editor cannot share it further', '42501');
delete from collections where id = (select id from c);
select tests.ok((select count(*) from collections where id = (select id from c)) = 1,
  'an editor cannot delete the collection');
delete from collection_members where collection_id = (select id from c) and user_id = (select dan from u);
select tests.ok((select count(*) from collections where id = (select id from c)) = 0,
  'a member can leave, and then no longer sees it');

-- Ending the friendship removes picked access and memberships.
select tests.login((select aisha from u));
insert into collection_members (collection_id, user_id) values ((select id from c), (select dan from u));
select tests.as_owner();
delete from friendships where requester_id = (select aisha from u) and addressee_id = (select dan from u);
select tests.ok((select count(*) from collection_members where collection_id = (select id from c)) = 0,
  'unfriending removes the collection membership');

select tests.as_owner();
select tests.ok(not has_function_privilege('anon', 'public.collection_role(uuid)', 'execute'),
  'anon cannot call collection_role');
select tests.ok(has_function_privilege('authenticated', 'public.shared_saved_places(int)', 'execute')
  and has_function_privilege('authenticated', 'public.friend_saved_counts()', 'execute'),
  'signed-in users can call the shared-places functions');

rollback;

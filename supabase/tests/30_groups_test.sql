begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('aisha') as aisha,
  tests.make_user('ben') as ben,
  tests.make_user('chloe') as chloe,
  tests.make_user('dan') as dan;
grant select on u to authenticated, anon;
insert into friendships values ((select aisha from u), (select ben from u), 'accepted');
insert into friendships values ((select aisha from u), (select dan from u), 'accepted');

select tests.login((select aisha from u));
-- The app creates a group and reads it back in one statement, as here.
with made as (insert into groups (owner_id, name) values ((select aisha from u), 'Supper crew') returning id)
select tests.eq((select count(*) from made), 1::bigint, 'the owner can create a group and read it back at once');
create temp table g on commit drop as select id from groups where name = 'Supper crew';
grant select on g to authenticated;
insert into group_members values ((select id from g), (select ben from u));
insert into group_members values ((select id from g), (select dan from u));
select tests.throws(
  format('insert into group_members values (%L, %L)', (select id from g), (select chloe from u)),
  'the owner can only add friends to a group', '42501');
select tests.throws(
  format('insert into groups (owner_id, name) values (%L, ''Fake'')', (select ben from u)),
  'you cannot create a group owned by someone else', '42501');

select tests.login((select ben from u));
select tests.eq((select count(*) from groups), 1, 'members can see the group');
select tests.eq((select count(*) from group_members), 2, 'members can see who is in it');
select tests.eq((select count(*) from profiles where id = (select dan from u)), 1,
  'members can see each other''s names, even when not friends');
select tests.throws(
  format('insert into group_members values (%L, %L)', (select id from g), (select chloe from u)),
  'members cannot add people', '42501');
update groups set name = 'Renamed';
select tests.eq((select count(*) from groups where name = 'Renamed'), 0,
  'members cannot rename the group');
delete from group_members where user_id = (select dan from u);
select tests.eq((select count(*) from group_members), 2, 'members cannot remove others');
delete from group_members where user_id = (select ben from u);
select tests.eq((select count(*) from groups), 0, 'members can leave (and then lose access)');

select tests.login((select chloe from u));
select tests.eq((select count(*) from groups), 0, 'strangers cannot see the group');
select tests.eq((select count(*) from group_members), 0, 'strangers cannot see members');

select tests.login((select aisha from u));
delete from group_members where user_id = (select dan from u);
select tests.eq((select count(*) from group_members), 0, 'the owner can remove members');
select block_user((select ben from u));
delete from groups;
select tests.eq((select count(*) from groups), 0, 'the owner can delete the group');

rollback;

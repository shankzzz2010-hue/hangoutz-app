begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('ada') as ada,     -- adult, the viewer
  tests.make_user('ben') as ben,     -- adult friend, default sharing
  tests.make_user('cai') as cai,     -- teen friend, default private
  tests.make_user('dee') as dee,     -- adult friend who turned sharing off
  tests.make_user('eve') as eve,     -- adult stranger
  tests.make_user('fay') as fay,     -- adult, was a friend, now blocked
  tests.make_user('gus') as gus;     -- friend with no birth year
grant select on u to anon, authenticated;
insert into friendships values
  ((select ada from u), (select ben from u), 'accepted'),
  ((select ada from u), (select cai from u), 'accepted'),
  ((select ada from u), (select dee from u), 'accepted'),
  ((select ada from u), (select gus from u), 'accepted'),
  ((select fay from u), (select ada from u), 'blocked');
insert into profile_private values
  ((select ada from u), extract(year from now())::int - 30),
  ((select ben from u), extract(year from now())::int - 25),
  ((select cai from u), extract(year from now())::int - 15),
  ((select dee from u), extract(year from now())::int - 40),
  ((select eve from u), extract(year from now())::int - 22),
  ((select fay from u), extract(year from now())::int - 33);

insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status)
values ('workshop', 'Workshop', 'workshop', 'arts_culture', 'Make your own prints with us.', 'Print Co', 'admin', 'published'),
       ('hidden', 'Hidden', 'event', 'other', 'Not published yet, still waiting for review.', 'Someone', 'admin', 'pending');
create temp table o on commit drop as
  select (select id from opportunities where slug = 'workshop') as w,
         (select id from opportunities where slug = 'hidden') as h;
grant select on o to anon, authenticated;

-- Everyone but ada marks interest in the workshop (seeded directly; the write guard is tested in 95).
alter table opportunity_participation disable trigger user;
insert into opportunity_participation (user_id, opportunity_id, state) values
  ((select ben from u), (select w from o), 'interested'),
  ((select cai from u), (select w from o), 'saved'),
  ((select dee from u), (select w from o), 'interested'),
  ((select eve from u), (select w from o), 'interested'),
  ((select fay from u), (select w from o), 'interested'),
  ((select gus from u), (select w from o), 'interested'),
  ((select ben from u), (select h from o), 'saved');
alter table opportunity_participation enable trigger user;

-- Defaults by age ------------------------------------------------------------------------
select tests.login((select cai from u));
select tests.ok(my_listing_visibility() = 'private', 'teens share with no one by default');
select tests.login((select gus from u));
select tests.ok(my_listing_visibility() = 'private', 'no birth year means private by default');
select tests.login((select ben from u));
select tests.ok(my_listing_visibility() = 'friends', 'adults share with friends by default');
select tests.login((select dee from u));
update profiles set listing_visibility = 'private' where id = auth.uid();
select tests.ok(my_listing_visibility() = 'private', 'an adult can turn sharing off');
select tests.throws('update profiles set listing_visibility = ''everyone'' where id = auth.uid()',
  'there is no public setting', '23514');

-- What ada sees ----------------------------------------------------------------------------
select tests.login((select ada from u));
select tests.eq((select count(*) from friends_interested(array[(select w from o)])), 1,
  'only the adult friend who shares shows up');
select tests.ok((select user_id from friends_interested(array[(select w from o)])) = (select ben from u),
  'and it is ben');
select tests.eq((select count(*) from friends_interested(array[(select h from o)])), 0,
  'interest in a listing the viewer cannot see is never revealed');
select tests.eq((select count(*) from opportunity_participation where user_id <> auth.uid()), 0,
  'raw participation rows of friends stay private');
select tests.throws('select listing_visibility_of(auth.uid())',
  'the visibility helper is not callable directly', '42501');

-- Registered and beyond is never shared, even with friends.
select tests.login((select ben from u));
update opportunity_participation set state = 'registered' where opportunity_id = (select w from o);
select tests.login((select ada from u));
select tests.eq((select count(*) from friends_interested(array[(select w from o)])), 0,
  'a registration is never shown to friends');

-- A teen who opts in becomes visible to friends; strangers still see nothing.
select tests.login((select cai from u));
update profiles set listing_visibility = 'friends' where id = auth.uid();
select tests.login((select ada from u));
select tests.eq((select count(*) from friends_interested(array[(select w from o)])), 1,
  'a teen who turns sharing on is visible to friends');
select tests.login((select eve from u));
select tests.eq((select count(*) from friends_interested(array[(select w from o)])), 0,
  'strangers see no one');
select tests.login((select fay from u));
select tests.eq((select count(*) from friends_interested(array[(select w from o)])), 0,
  'blocked people see no one');
select tests.as_anon();
select tests.throws(format('select * from friends_interested(array[%L]::uuid[])', (select w from o)),
  'signed-out visitors cannot call it', '42501');

-- Group shared lists -----------------------------------------------------------------------
select tests.login((select ada from u));
insert into groups (owner_id, name) values ((select ada from u), 'Weekend crew');
create temp table g on commit drop as select id from groups where name = 'Weekend crew';
grant select on g to authenticated;
insert into group_members values ((select id from g), (select ben from u));
insert into group_listings (group_id, opportunity_id, note)
values ((select id from g), (select w from o), 'Shall we?');
select tests.throws(
  format('insert into group_listings (group_id, opportunity_id) values (%L, %L)', (select id from g), (select h from o)),
  'cannot share a listing you cannot see', '42501');

select tests.login((select ben from u));
select tests.eq((select count(*) from group_listings), 1, 'members see the shared list');
select tests.throws(
  format('insert into group_listings (group_id, opportunity_id, added_by) values (%L, %L, %L)',
    (select id from g), (select w from o), (select ada from u)),
  'cannot add on someone else''s behalf', '42501');
delete from group_listings;
select tests.eq((select count(*) from group_listings), 1, 'members cannot remove what others shared');

select tests.login((select eve from u));
select tests.eq((select count(*) from group_listings), 0, 'strangers cannot see a group''s list');
select tests.throws(
  format('insert into group_listings (group_id, opportunity_id) values (%L, %L)', (select id from g), (select w from o)),
  'strangers cannot add to a group''s list', '42501');

select tests.login((select ada from u));
select tests.ok((export_my_data() -> 'listings_shared_to_groups' -> 0 ->> 'note') = 'Shall we?',
  'shared listings are in the data export');
delete from group_listings;
select tests.eq((select count(*) from group_listings), 0, 'the person who shared can remove it');

rollback;

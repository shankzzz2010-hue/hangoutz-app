-- v4 release 3: private details, the interest list and "Not for me".
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
select tests.activate_samples(3);
create temp table u on commit drop as
  select n, tests.make_user('we_' || n) as id from generate_series(1, 4) n;
create temp table y on commit drop as select extract(year from now())::int as now;
grant select on u, y to authenticated, anon, service_role;
insert into friendships (requester_id, addressee_id, status)
  select a.id, b.id, 'accepted' from u a, u b where a.n = 1 and b.n = 2;

-- The list
select tests.as_anon();
select tests.ok((select count(*) from interest_catalogue) >= 220, 'visitors can read a list of 220 or more');
select tests.ok(not exists (select 1 from interest_catalogue c, unnest(c.related) r
  where not exists (select 1 from interest_catalogue x where x.key = r)), 'every related interest exists');
select tests.throws($$insert into interest_catalogue (key, label, section) values ('nope', 'Nope', 'Nope')$$,
  'nobody writes to the list through the API', '42501');

-- Private details
select tests.throws('select * from profile_private', 'visitors read no private details', '42501');
select tests.throws('select set_my_basics(2000, null, null)', 'or write them', '42501');
select tests.login((select id from u where n = 1));
select tests.ok((select set_my_basics(now - 30, 'woman', 'Clementi') from y) = 'adult', 'an adult gives all three');
select tests.ok((select gender || home_area from profile_private) = 'womanClementi', 'and reads them back');
select tests.eq((select count(*) from meeting_areas), 0, 'an area here does not switch on meeting halfway');
select tests.throws($$select set_my_basics(2000, 'dragon', null)$$, 'only the listed genders', '23514');
select tests.throws($$select set_my_basics(2000, null, 'Blk 12 Clementi Ave 3')$$, 'a town, never an address', '23514');
select tests.throws((select format('select set_my_basics(%s, null, null)', now - 12) from y), 'under 13 is refused', '22023');
select tests.throws('update profile_private set gender = null', 'no writing round the function', '42501');
select tests.throws('delete from profile_private', 'or deleting round it', '42501');
select tests.login((select id from u where n = 2));
select tests.eq((select count(*) from profile_private), 0, 'a friend reads none of it');
select tests.throws((select format('select age_band_of(%L)', id) from u where n = 1), 'or anyone else''s age band', '42501');
select tests.login((select id from u where n = 3));
select tests.eq((select count(*) from profile_private), 0, 'nor does a stranger');

select tests.login((select id from u where n = 1));
select tests.ok((select set_my_basics(null, null, null)) is null, 'all three can be deleted');
select tests.ok((select birth_year is null and gender is null and home_area is null and under18_until is null
  from profile_private), 'and nothing is left behind for an adult');

-- Under-18 protection cannot be typed away
select tests.login((select id from u where n = 3));
select tests.ok((select set_my_basics(now - 15, null, null) from y) = 'teen', 'a teenager');
select tests.ok((select set_my_basics(now - 30, null, null) from y) = 'teen', 'stays one after typing an older year');
select tests.ok((select set_my_basics(null, null, null)) = 'teen', 'and after deleting it');
select tests.ok((select set_my_basics(now - 30, null, null) from y) = 'teen', 'and after typing it again');
select tests.eq((select under18_until::int from profile_private), (select now + 4 from y), 'the year it ends is kept, and theirs to see');
select tests.ok(not can_see_adult_places(), 'adults-only places stay hidden');
select tests.throws($$update profiles set interests = array['first_dates'] where id = auth.uid()$$,
  'first dates is for adults', '22023');
update profiles set interests = array['studying', 'mechanical_keyboards'] where id = auth.uid();
select tests.eq((select cardinality(interests) from profiles where id = auth.uid()), 2, 'other interests are fine');

select tests.login((select id from u where n = 1));
select tests.ok((select set_my_basics(now - 30, null, null) from y) = 'adult', 'an adult again');
update profiles set interests = array['first_dates', 'studying'] where id = auth.uid();
select tests.ok((select set_my_basics(null, null, null)) is null, 'without a birth year');
select tests.ok((select interests from profiles where id = auth.uid()) = array['studying'], 'adults-only interests go');

-- Fifty in all
select tests.throws($$update profiles set interests = array(select 'x' || translate(n::text, '0123456789', 'abcdefghij') || 'x' from generate_series(1, 51) n) where id = auth.uid()$$,
  'fifty-one interests are too many', '23514');
update profiles set interests = array(select 'x' || translate(n::text, '0123456789', 'abcdefghij') || 'x' from generate_series(1, 45) n) where id = auth.uid();
select tests.throws($$update profiles set custom_interests = array['aa','bb','cc','dd','ee','ff'] where id = auth.uid()$$,
  'typed ones count towards the fifty', '23514');
select tests.throws($$update profiles set custom_interests = array['fuck'] where id = auth.uid()$$, 'the profanity filter still reads typed ones');

-- Signing up in one step
select tests.as_owner();
create temp table fresh on commit drop as select tests.make_user('we_new') as id;
grant select on fresh to authenticated;
delete from profiles where username = 'we_new';
select tests.login((select id from fresh));
select tests.throws((select format('select create_my_profile(''we_new'', ''New'', %s)', now - 11) from y), 'no account under 13', '22023');
select tests.throws('select create_my_profile(''we_new'', ''New'', null)', 'the birth year is required', '22023');
select tests.eq((select count(*) from profiles where id = auth.uid()), 0, 'and nothing was kept');
select create_my_profile('we_new', 'New', (select now - 20 from y), 'prefer_not_to_say', 'Yishun');
select tests.ok(my_age_band() = 'adult' and exists (select 1 from profiles where id = auth.uid()), 'profile and details in one step');

-- Not for me
select tests.login((select id from u where n = 1));
insert into not_for_me (place_id) values (tests.place(1));
with made as (insert into not_for_me (kind) values ('golf') returning id) select tests.eq((select count(*) from made), 1, 'hide a place, or a whole kind');
select tests.throws(format('insert into not_for_me (place_id) values (%L)', tests.place(1)), 'once each', '23505');
select tests.throws(format('insert into not_for_me (place_id, kind) values (%L, ''golf'')', tests.place(2)), 'one thing at a time', '23514');
select tests.throws((select format('insert into not_for_me (user_id, kind) values (%L, ''golf'')', id) from u where n = 2), 'never for someone else', '42501');
select tests.ok(export_my_data() ? 'not_for_me' and export_my_data() ? 'private_details' and export_my_data() ? 'after_visit_answers',
  'the data download covers it, and what came before');
select tests.login((select id from u where n = 2));
select tests.eq((select count(*) from not_for_me), 0, 'a friend never learns what someone hid');
select tests.login((select id from u where n = 1));
delete from not_for_me where kind = 'golf';
select tests.eq((select count(*) from not_for_me), 1, 'and it can be undone');
select tests.as_anon();
select tests.throws('select * from not_for_me', 'visitors read none of it', '42501');
rollback;
